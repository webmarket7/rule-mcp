import { z } from 'zod';

export const inputSchemaShape = {
  sourceAlias: z.string().min(1).describe(
    'Account alias to copy FROM, e.g. "account_7076".'
  ),
  sourceTemplateId: z.number().int().positive().describe(
    'ID of the template in the source account to copy.'
  ),
  targetAlias: z.string().min(1).describe(
    'Account alias to copy TO, e.g. "account_7391".'
  ),
};
