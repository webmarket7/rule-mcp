import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BrandStyle, BrandStyleColour, BrandStyleFont, RcmlDocument } from '@rule/sdk';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { inputSchemaShape } from './schemas.js';

type BrandColourSlot = BrandStyleColour['type'];
type BrandFontRole = BrandStyleFont['type'];

interface ColourDiff {
  slot: BrandColourSlot;
  source: string | null;
  target: string | null;
}

interface FontDiff {
  role: BrandFontRole;
  sourceName: string | null;
  targetName: string | null;
}

function extractBrandStyleIdFromRcml(doc: unknown): number | null {
  if (!doc || typeof doc !== 'object') return null;
  const rcml = doc as { children?: unknown[] };
  const head = rcml.children?.find(
    (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-head'
  ) as { children?: unknown[] } | undefined;
  if (!head?.children) return null;
  const brandNode = head.children.find(
    (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-brand-style'
  ) as { attributes?: { id?: string | number } } | undefined;
  const rawId = brandNode?.attributes?.id;
  if (rawId === undefined || rawId === null) return null;
  const parsed = typeof rawId === 'number' ? rawId : Number.parseInt(String(rawId), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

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

function coloursDiffer(a: BrandStyle, b: BrandStyle): ColourDiff[] {
  const slots: BrandColourSlot[] = ['accent', 'brand', 'dark', 'light', 'side'];
  const aBy = new Map<BrandColourSlot, string>();
  const bBy = new Map<BrandColourSlot, string>();
  (a.colours ?? []).forEach((c) => aBy.set(c.type, c.hex.toLowerCase()));
  (b.colours ?? []).forEach((c) => bBy.set(c.type, c.hex.toLowerCase()));
  const diffs: ColourDiff[] = [];
  for (const slot of slots) {
    const sv = aBy.get(slot) ?? null;
    const tv = bBy.get(slot) ?? null;
    if (sv !== tv) diffs.push({ slot, source: sv, target: tv });
  }
  return diffs;
}

function fontsDiffer(a: BrandStyle, b: BrandStyle): FontDiff[] {
  const roles: BrandFontRole[] = ['title', 'body'];
  const aBy = new Map<BrandFontRole, string>();
  const bBy = new Map<BrandFontRole, string>();
  (a.fonts ?? []).forEach((f) => aBy.set(f.type, (f.originName ?? f.name).toLowerCase()));
  (b.fonts ?? []).forEach((f) => bBy.set(f.type, (f.originName ?? f.name).toLowerCase()));
  const diffs: FontDiff[] = [];
  for (const role of roles) {
    const sv = aBy.get(role);
    const tv = bBy.get(role);
    if ((sv ?? null) !== (tv ?? null)) {
      diffs.push({
        role,
        sourceName: (a.fonts ?? []).find((f) => f.type === role)?.originName ?? (a.fonts ?? []).find((f) => f.type === role)?.name ?? null,
        targetName: (b.fonts ?? []).find((f) => f.type === role)?.originName ?? (b.fonts ?? []).find((f) => f.type === role)?.name ?? null,
      });
    }
  }
  return diffs;
}

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('cross-account-copy-template-plan', {
    title: 'Copy Template (Cross-Account) — Plan',
    description:
      'Step 1 of a two-step cross-account template copy workflow. Fetches the source ' +
      'template, copies it into the target account as a new template, searches the ' +
      'target account for a brand style with the same name as the source template\'s ' +
      'brand style, and compares them. Returns a scenario ("A", "B1", or "B2") plus ' +
      'recommended follow-up actions.\n\n' +
      'Scenarios:\n' +
      '- A: no brand style with the same name in target. Recommended actions: ' +
      '"use-default", "copy-bs", "cancel".\n' +
      '- B1: brand style with the same name found in target AND styles match. Plan ' +
      'automatically links the target brand style to the new template. No follow-up ' +
      'action needed.\n' +
      '- B2: brand style with the same name found in target BUT styles differ. ' +
      'Recommended actions: "update-bs", "create-new-bs", "cancel". A diff of colours ' +
      'and fonts is returned so the user can decide.\n\n' +
      'After receiving the plan, call `cross-account-copy-template-apply` with the ' +
      'chosen action to complete the copy. If you choose to cancel, the tool will ' +
      'delete the newly copied template from the target.\n\n' +
      'Note: this first version only rewrites `rc-brand-style.id` in the template — it ' +
      'does NOT regenerate `rc-attributes` from the target brand style. As a result the ' +
      'Style tab in the target editor may show "Custom" until a full rebranding pass is ' +
      'run separately.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const sourceClient = getRuleClient(config, args.sourceAlias);
      const targetClient = getRuleClient(config, args.targetAlias);

      const sourceTemplate = await sourceClient.templates.get(args.sourceTemplateId);
      if (!sourceTemplate) {
        return {
          content: [{ type: 'text', text: `Source template ${args.sourceTemplateId} not found in ${args.sourceAlias}.` }],
          isError: true,
        };
      }
      if (sourceTemplate.messageType !== 'email') {
        return {
          content: [{ type: 'text', text: `Template ${args.sourceTemplateId} is not an email template (messageType=${sourceTemplate.messageType}).` }],
          isError: true,
        };
      }
      if (!sourceTemplate.content) {
        return {
          content: [{ type: 'text', text: `Source template ${args.sourceTemplateId} has no content body.` }],
          isError: true,
        };
      }

      const sourceContent = sourceTemplate.content as RcmlDocument;
      const sourceBsId = extractBrandStyleIdFromRcml(sourceContent);
      if (sourceBsId === null) {
        return {
          content: [{ type: 'text', text: 'Source template has no rc-brand-style declaration in rc-head. Cannot resolve the brand style to copy.' }],
          isError: true,
        };
      }

      const sourceBs = await sourceClient.brandStyles.get(sourceBsId);
      if (!sourceBs) {
        return {
          content: [{ type: 'text', text: `Source brand style ${sourceBsId} referenced in the template was not found in ${args.sourceAlias}.` }],
          isError: true,
        };
      }

      const targetBsList = await targetClient.brandStyles.list();
      const targetBsMatch = targetBsList.find((s) => s.name.toLowerCase() === sourceBs.name.toLowerCase());

      const copied = await targetClient.templates.createEmailTemplate({
        name: sourceTemplate.name,
        content: sourceContent,
      });
      if (!copied.id) {
        return {
          content: [{ type: 'text', text: 'Failed to create copied template in target account.' }],
          isError: true,
        };
      }
      const targetTemplateId = copied.id;

      if (!targetBsMatch) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              scenario: 'A',
              targetTemplateId,
              sourceTemplateName: sourceTemplate.name,
              sourceBrandStyle: { id: sourceBs.id, name: sourceBs.name },
              targetBrandStyle: null,
              recommendedActions: ['use-default', 'copy-bs', 'cancel'],
              message: `No brand style named "${sourceBs.name}" was found in ${args.targetAlias}. Ask the user how to proceed:\n- "use-default" — use the target account's default brand style.\n- "copy-bs" — create a new brand style in target with the same colours/fonts.\n- "cancel" — delete the copied template.`,
            }, null, 2),
          }],
        };
      }

      const targetBsFull = await targetClient.brandStyles.get(targetBsMatch.id);
      if (!targetBsFull) {
        return {
          content: [{ type: 'text', text: `Target brand style ${targetBsMatch.id} could not be fetched.` }],
          isError: true,
        };
      }

      const coloursDiff = coloursDiffer(sourceBs, targetBsFull);
      const fontsDiff = fontsDiffer(sourceBs, targetBsFull);
      const stylesMatch = coloursDiff.length === 0 && fontsDiff.length === 0;

      if (stylesMatch) {
        const updatedRcml = setBrandStyleIdInRcml(sourceContent, targetBsFull.id);
        await targetClient.templates.updateEmailTemplate(targetTemplateId, { content: updatedRcml });
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              scenario: 'B1',
              targetTemplateId,
              sourceTemplateName: sourceTemplate.name,
              sourceBrandStyle: { id: sourceBs.id, name: sourceBs.name },
              targetBrandStyle: { id: targetBsFull.id, name: targetBsFull.name },
              message: `Brand style "${sourceBs.name}" exists in target and colours/fonts match. Template ${targetTemplateId} has been linked to target brand style ${targetBsFull.id}. No follow-up action needed.`,
              recommendedActions: [],
            }, null, 2),
          }],
        };
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            scenario: 'B2',
            targetTemplateId,
            sourceTemplateName: sourceTemplate.name,
            sourceBrandStyle: { id: sourceBs.id, name: sourceBs.name },
            targetBrandStyle: { id: targetBsFull.id, name: targetBsFull.name },
            stylesDiff: { coloursDiff, fontsDiff },
            recommendedActions: ['update-bs', 'create-new-bs', 'cancel'],
            message: `Brand style "${sourceBs.name}" exists in target but colours/fonts differ. Ask the user how to proceed:\n- "update-bs" — overwrite target brand style ${targetBsFull.id} with source colours/fonts.\n- "create-new-bs" — create a new brand style in target (source name + " (copy)") and link the template to it.\n- "cancel" — delete the copied template ${targetTemplateId}.`,
          }, null, 2),
        }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Cross-account template copy plan failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
