import { z } from 'zod';
import { hexColorSchema, httpsUrlSchema } from '../generate-email-theme/schemas.js';

export const inputSchemaShape = {
  name: z.string().min(1).describe(
    'Human-readable brand style name shown in the Rule.io dashboard, e.g. "Purple Welcome Palette".'
  ),
  brandColor: hexColorSchema.optional().describe(
    'Main brand color (hex). Maps to the Secondary theme slot in emails — used for ' +
    'brand-highlighted sections and accents.'
  ),
  accentColor: hexColorSchema.optional().describe(
    'Accent / CTA color (hex). Maps to the Primary theme slot — used as the CTA button background.'
  ),
  lightColor: hexColorSchema.optional().describe(
    'Light color (hex). Maps to the Body theme slot — the content area background inside the email.'
  ),
  sideColor: hexColorSchema.optional().describe(
    'Side / canvas color (hex). Maps to the Background theme slot — the outer email canvas.'
  ),
  darkColor: hexColorSchema.optional().describe(
    'Dark color (hex). Used as the default text color in derived themes.'
  ),
  websiteUrl: httpsUrlSchema.optional().describe(
    'Brand website URL. Stored as a link entry with type "website".'
  ),
  isDefault: z.boolean().optional().describe(
    'Set this brand style as the account default. Only one brand style can be default at a time.'
  ),
};
