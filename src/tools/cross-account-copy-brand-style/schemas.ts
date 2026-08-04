import { z } from 'zod';

const colourTypeEnum = z.enum(['accent', 'brand', 'dark', 'light', 'side']);
const linkTypeEnum = z.enum(['facebook', 'instagram', 'linkedin', 'tiktok', 'twitter', 'x', 'website']);
const fontRoleEnum = z.enum(['title', 'body']);
const fontOriginEnum = z.enum(['system', 'google', 'custom']);
const imageTypeEnum = z.enum(['logo', 'icon', 'symbol', 'banner']);

const overrideAssetSource = z
  .object({
    name: z.string().optional().describe('Filename to associate with the asset (e.g. "logo.png").'),
    base64: z.string().optional().describe(
      'Base64-encoded file. Can be either a raw base64 string OR a full data URL ' +
      '("data:image/png;base64,..."). MCP wraps raw base64 in a data URL automatically.'
    ),
    url: z.string().url().optional().describe(
      'URL to download the asset from. MCP fetches it and converts to a data URL. ' +
      'Use base64 for local files, url for remote assets.'
    ),
  })
  .refine((v) => Boolean(v.base64 || v.url), {
    message: 'Either base64 or url must be provided.',
  });

const colourOverride = z.object({
  type: colourTypeEnum,
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Expected #RRGGBB hex.'),
  brightness: z.number().int().min(0).max(255),
});

const linkOverride = z.object({
  type: linkTypeEnum,
  link: z.string().url(),
});

const fontOverride = z.object({
  type: fontRoleEnum,
  name: z.string().min(1),
  origin: fontOriginEnum,
  originId: z.string().optional(),
  weights: z.array(z.string()).optional(),
  file: overrideAssetSource.optional().describe(
    'Font file — required only when origin is "custom". Ignored for system/google.'
  ),
});

const imageOverride = z.object({
  type: imageTypeEnum,
  file: overrideAssetSource,
});

const overridesSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  isDefault: z.boolean().optional(),
  colours: z.array(colourOverride).optional().describe(
    'Colour slots to override. Merged by `type` — provided slots replace source values, ' +
    'omitted slots keep source values.'
  ),
  removeColours: z.array(colourTypeEnum).optional().describe(
    'Colour types to drop from the copied brand style (e.g. ["accent"]).'
  ),
  links: z.array(linkOverride).optional().describe(
    'Links to override. Merged by `type` — provided links replace source values, ' +
    'omitted links keep source values.'
  ),
  removeLinks: z.array(linkTypeEnum).optional().describe(
    'Link types to drop from the copied brand style (e.g. ["facebook"]).'
  ),
  fonts: z.array(fontOverride).optional().describe(
    'Fonts to override. Merged by `type` — provided fonts replace source values, ' +
    'omitted fonts keep source values. For origin="custom", pass `file.base64` or `file.url`.'
  ),
  removeFonts: z.array(fontRoleEnum).optional().describe(
    'Font roles to drop from the copied brand style (e.g. ["title"]).'
  ),
  images: z.array(imageOverride).optional().describe(
    'Images to override. Merged by `type` — provided images replace source values, ' +
    'omitted images keep source values. Pass `file.base64` or `file.url`.'
  ),
  removeImages: z.array(imageTypeEnum).optional().describe(
    'Image types to drop from the copied brand style (e.g. ["logo"]).'
  ),
});

export type Overrides = z.infer<typeof overridesSchema>;

export const inputSchemaShape = {
  sourceAlias: z.string().min(1).describe(
    'Account alias to copy FROM, e.g. "account_7076". Must be configured in .env.'
  ),
  sourceBrandStyleId: z.number().int().positive().describe(
    'ID of the brand style in the source account. Use ' +
    '`cross-account-list-brand-styles` with the source alias to discover valid IDs.'
  ),
  targetAlias: z.string().min(1).describe(
    'Account alias to copy TO, e.g. "account_7391". Must be configured in .env.'
  ),
  newName: z.string().min(1).optional().describe(
    'Name for the new brand style in the target account. If omitted, uses the ' +
    'source brand style name. Deprecated in favour of `overrides.name` — kept for ' +
    'backward compatibility.'
  ),
  includeAssets: z.boolean().optional().describe(
    'When true, also copies custom font files from the source (downloading them ' +
    'from S3 and re-uploading). Defaults to false — colours, links, non-custom fonts ' +
    '(system + Google), and images (logo/icon) are always copied. Failed downloads ' +
    'are skipped with a note in the response.'
  ),
  overrides: overridesSchema.optional().describe(
    'Optional overrides applied on top of the source brand style. Any field listed ' +
    'here replaces the source value; anything not listed keeps the source value. ' +
    'Use `remove*` arrays to drop specific slots entirely. For custom fonts/images ' +
    'pass either `file.base64` (raw base64 or full data URL) or `file.url` (URL to ' +
    'download from). Only one of the two is required per file.'
  ),
};
