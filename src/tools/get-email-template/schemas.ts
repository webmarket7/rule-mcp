import { z } from 'zod';

export const inputSchemaShape = {
  id: z.number().int().positive().describe(
    'Template ID as returned by create-email-template or listed in the Rule.io dashboard.'
  ),
};
