import { z } from 'zod';

export const inputSchemaShape = {
  id: z.number().int().positive().describe(
    'Template ID to delete. Get it from create-email-template response, get-email-template, ' +
    'or Rule.io dashboard. This permanently removes the template — any dynamic sets ' +
    'referencing it should be deleted or reassigned first.'
  ),
};
