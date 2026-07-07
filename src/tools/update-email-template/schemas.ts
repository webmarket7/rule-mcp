import { z } from 'zod';

export const inputSchemaShape = {
  id: z.number().int().positive().describe(
    'Template ID to update. Get it from create-email-template response or from Rule.io dashboard.'
  ),
  rcml: z.string().optional().describe(
    'Validated RcmlDocument as a JSON string. Call generate-email-rcml-doc first to apply ' +
    'the theme and confirm the document is valid before passing it here. Omit to leave the ' +
    'template content unchanged (e.g. when renaming only).'
  ),
  name: z.string().optional().describe(
    'New template name. Omit to keep the existing name unchanged.'
  ),
};
