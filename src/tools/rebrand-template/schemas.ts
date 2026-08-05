import { z } from 'zod';

export const inputSchemaShape = {
  templateId: z.number().int().positive().describe(
    'ID of the email template to rebrand (in the account represented by the primary API key, ' +
    'unless `alias` is provided).'
  ),
  brandStyleId: z.number().int().positive().optional().describe(
    'ID of the brand style to apply. Defaults to the current `rc-brand-style.id` inside the ' +
    'template head — pass explicitly to switch to a different brand style.'
  ),
  alias: z.string().min(1).optional().describe(
    'Optional account alias (from `list-configured-accounts`) to operate against. If omitted, ' +
    'the primary account (RULECOM_API_KEY) is used.'
  ),
  dryRun: z.boolean().optional().describe(
    'When true, do NOT persist changes — return the rebranded RCML in the response instead. ' +
    'Useful for previewing the effect of applying a brand style before overwriting a template.'
  ),
};
