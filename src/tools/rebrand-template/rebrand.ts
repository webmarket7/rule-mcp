import { applyTheme, emailThemeFromBrandStyle, type RcmlDocument } from '@rule/sdk';
import type { RuleClient } from '@rule/sdk';

function extractBrandStyleIdFromRcml(doc: unknown): number | null {
  if (!doc || typeof doc !== 'object') return null;
  const rcml = doc as { children?: unknown[] };
  const head = rcml.children?.find(
    (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-head',
  ) as { children?: unknown[] } | undefined;
  if (!head?.children) return null;
  const brandNode = head.children.find(
    (c) => typeof c === 'object' && c !== null && (c as { tagName?: string }).tagName === 'rc-brand-style',
  ) as { attributes?: { id?: string | number } } | undefined;
  const rawId = brandNode?.attributes?.id;
  if (rawId === undefined || rawId === null) return null;
  const parsed = typeof rawId === 'number' ? rawId : Number.parseInt(String(rawId), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export interface RebrandTemplateInput {
  client: RuleClient;
  templateId: number;
  brandStyleId?: number;
  dryRun?: boolean;
}

export interface RebrandTemplateResult {
  templateId: number;
  templateName: string;
  brandStyleId: number;
  brandStyleName: string;
  persisted: boolean;
  rebrandedRcml?: RcmlDocument;
}

export async function rebrandTemplate(input: RebrandTemplateInput): Promise<RebrandTemplateResult> {
  const { client, templateId, dryRun } = input;

  const template = await client.templates.get(templateId);
  if (!template) throw new Error(`Template ${templateId} not found.`);
  if (template.messageType !== 'email') {
    throw new Error(`Template ${templateId} is not an email template (messageType=${template.messageType}).`);
  }
  if (!template.content) {
    throw new Error(`Template ${templateId} has no content body.`);
  }

  const rcml = template.content as RcmlDocument;
  const currentBsId = extractBrandStyleIdFromRcml(rcml);
  const targetBsId = input.brandStyleId ?? currentBsId;
  if (!targetBsId) {
    throw new Error(
      `Template ${templateId} has no rc-brand-style in head and no brandStyleId was provided.`,
    );
  }

  const brandStyle = await client.brandStyles.get(targetBsId);
  if (!brandStyle) throw new Error(`Brand style ${targetBsId} not found.`);

  const theme = emailThemeFromBrandStyle(brandStyle);
  const rebranded = applyTheme(rcml, { ...theme, brandStyleId: brandStyle.id });

  if (dryRun) {
    return {
      templateId,
      templateName: template.name,
      brandStyleId: brandStyle.id,
      brandStyleName: brandStyle.name,
      persisted: false,
      rebrandedRcml: rebranded,
    };
  }

  await client.templates.updateEmailTemplate(templateId, { content: rebranded });

  return {
    templateId,
    templateName: template.name,
    brandStyleId: brandStyle.id,
    brandStyleName: brandStyle.name,
    persisted: true,
  };
}
