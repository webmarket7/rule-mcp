import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type {
  BrandStyle,
  BrandStyleColourEntry,
  BrandStyleFontEntry,
  BrandStyleLinkEntry,
  BrandStyleLinkType,
  CreateBrandStylePayload,
  RcmlDocument,
} from '@rule/sdk';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { inputSchemaShape } from './schemas.js';

function setBrandStyleIdInRcml(doc: RcmlDocument, newId: number): RcmlDocument {
  const clone = JSON.parse(JSON.stringify(doc)) as RcmlDocument & { children?: unknown[] };
  const head = clone.children?.find(
    (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-head'
  ) as { children?: unknown[] } | undefined;
  if (head?.children) {
    const brandNode = head.children.find(
      (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-brand-style'
    ) as { attributes?: Record<string, string | number> } | undefined;
    if (brandNode) {
      brandNode.attributes = { ...(brandNode.attributes ?? {}), id: String(newId) };
    }
  }
  return clone;
}

function buildPayloadFromSource(source: BrandStyle, overrideName?: string): CreateBrandStylePayload {
  const colours: BrandStyleColourEntry[] = (source.colours ?? []).map((c) => ({
    type: c.type,
    hex: c.hex,
    brightness: c.brightness,
  }));

  const links: BrandStyleLinkEntry[] = (source.links ?? []).map((l) => ({
    type: l.type as BrandStyleLinkType,
    link: l.link,
  }));

  const systemFonts: BrandStyleFontEntry[] = (source.fonts ?? [])
    .filter((f) => f.origin === 'system')
    .map((f) => {
      const entry: BrandStyleFontEntry = {
        type: f.type,
        name: f.name,
        origin: 'system',
      };
      if (f.originId !== null && f.originId !== undefined) {
        entry.originId = String(f.originId);
      }
      if (f.weights) {
        entry.weights = f.weights;
      }
      return entry;
    });

  return {
    name: overrideName ?? source.name,
    ...(source.description !== null && source.description !== undefined
      ? { description: source.description }
      : {}),
    ...(colours.length > 0 ? { colours } : {}),
    ...(links.length > 0 ? { links } : {}),
    ...(systemFonts.length > 0 ? { fonts: systemFonts } : {}),
  };
}

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('cross-account-copy-template-apply', {
    title: 'Copy Template (Cross-Account) — Apply',
    description:
      'Step 2 of the cross-account template copy workflow. Executes the follow-up ' +
      'action chosen by the user based on the plan returned by ' +
      '`cross-account-copy-template-plan`. This tool either links a brand style to the ' +
      'copied template or deletes the copied template (on cancel).\n\n' +
      'Actions:\n' +
      '- "use-default": use the target account\'s default brand style.\n' +
      '- "copy-bs": copy the source brand style into the target and link it.\n' +
      '- "update-bs": overwrite the matched target brand style with source colours/fonts.\n' +
      '- "create-new-bs": create a new brand style in target with source colours/fonts.\n' +
      '- "cancel": delete the copied template.\n\n' +
      'Note: only `rc-brand-style.id` in the template head is rewritten. ' +
      '`rc-attributes` (fonts, classes, socials) is left as it was in the source. This ' +
      'means the Style tab in the editor may show "Custom" — a full rebranding pass is ' +
      'not part of this workflow yet.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const targetClient = getRuleClient(config, args.targetAlias);

      if (args.action === 'cancel') {
        await targetClient.templates.delete(args.targetTemplateId);
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              action: 'cancel',
              targetAlias: args.targetAlias,
              deletedTemplateId: args.targetTemplateId,
              message: `Copied template ${args.targetTemplateId} deleted from ${args.targetAlias}.`,
            }, null, 2),
          }],
        };
      }

      const targetTemplate = await targetClient.templates.get(args.targetTemplateId);
      if (!targetTemplate) {
        return {
          content: [{ type: 'text', text: `Target template ${args.targetTemplateId} not found in ${args.targetAlias}.` }],
          isError: true,
        };
      }
      if (!targetTemplate.content) {
        return {
          content: [{ type: 'text', text: `Target template ${args.targetTemplateId} has no content body.` }],
          isError: true,
        };
      }
      const targetContent = targetTemplate.content as RcmlDocument;
      let newBsId: number;
      let bsSummary: { id: number; name: string };

      if (args.action === 'use-default') {
        const list = await targetClient.brandStyles.list();
        const defaultItem = list.find((s) => s.isDefault);
        if (!defaultItem) {
          return {
            content: [{ type: 'text', text: `Target account ${args.targetAlias} has no default brand style. Choose a different action.` }],
            isError: true,
          };
        }
        newBsId = defaultItem.id;
        bsSummary = { id: defaultItem.id, name: defaultItem.name };
      } else if (args.action === 'copy-bs' || args.action === 'create-new-bs') {
        if (!args.sourceAlias || !args.sourceBrandStyleId) {
          return {
            content: [{ type: 'text', text: `Action "${args.action}" requires sourceAlias and sourceBrandStyleId.` }],
            isError: true,
          };
        }
        const sourceClient = getRuleClient(config, args.sourceAlias);
        const sourceBs = await sourceClient.brandStyles.get(args.sourceBrandStyleId);
        if (!sourceBs) {
          return {
            content: [{ type: 'text', text: `Source brand style ${args.sourceBrandStyleId} not found in ${args.sourceAlias}.` }],
            isError: true,
          };
        }
        const overrideName = args.action === 'create-new-bs' ? `${sourceBs.name} (copy)` : sourceBs.name;
        const payload = buildPayloadFromSource(sourceBs, overrideName);
        const created = await targetClient.brandStyles.createManually(payload);
        newBsId = created.id;
        bsSummary = { id: created.id, name: created.name };
      } else if (args.action === 'update-bs') {
        if (!args.sourceAlias || !args.sourceBrandStyleId || !args.targetBrandStyleId) {
          return {
            content: [{ type: 'text', text: 'Action "update-bs" requires sourceAlias, sourceBrandStyleId, and targetBrandStyleId.' }],
            isError: true,
          };
        }
        const sourceClient = getRuleClient(config, args.sourceAlias);
        const sourceBs = await sourceClient.brandStyles.get(args.sourceBrandStyleId);
        if (!sourceBs) {
          return {
            content: [{ type: 'text', text: `Source brand style ${args.sourceBrandStyleId} not found in ${args.sourceAlias}.` }],
            isError: true,
          };
        }
        const existing = await targetClient.brandStyles.get(args.targetBrandStyleId);
        if (!existing) {
          return {
            content: [{ type: 'text', text: `Target brand style ${args.targetBrandStyleId} not found in ${args.targetAlias}.` }],
            isError: true,
          };
        }
        const payload = buildPayloadFromSource(sourceBs, existing.name);
        const updated = await targetClient.brandStyles.update(args.targetBrandStyleId, payload);
        newBsId = updated.id;
        bsSummary = { id: updated.id, name: updated.name };
      } else {
        return {
          content: [{ type: 'text', text: `Unknown action: ${String(args.action)}` }],
          isError: true,
        };
      }

      const updatedRcml = setBrandStyleIdInRcml(targetContent, newBsId);
      await targetClient.templates.updateEmailTemplate(args.targetTemplateId, { content: updatedRcml });

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            action: args.action,
            targetAlias: args.targetAlias,
            targetTemplateId: args.targetTemplateId,
            linkedBrandStyle: bsSummary,
            note: 'Only rc-brand-style.id was rewritten in the template head. rc-attributes was left as-is from the source; the Style tab in the editor may show "Custom" until a full rebranding pass is run.',
          }, null, 2),
        }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Cross-account template copy apply failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
