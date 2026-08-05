import { z } from 'zod';

export const inputSchemaShape = {
  sourceAlias: z.string().min(1).describe(
    'Account alias to copy FROM, e.g. "account_7076". Must be configured in .env.'
  ),
  sourceCampaignId: z.number().int().positive().describe(
    'ID of the campaign in the source account to copy.'
  ),
  targetAlias: z.string().min(1).describe(
    'Account alias to copy TO, e.g. "account_7391". Must be configured in .env.'
  ),
  targetBrandStyleId: z.number().int().positive().optional().describe(
    'Optional target brand style ID. When provided, the copied template will be rebranded ' +
    'to this brand style via applyTheme() so the editor "Style" tab reflects it. When ' +
    'omitted, the copied template keeps whatever brand-style reference the source RCML had ' +
    '(may show "Custom" in the target editor if that ID does not exist in the target account).'
  ),
  newName: z.string().min(1).optional().describe(
    'Name for the new campaign in the target account. If omitted, uses the source campaign name.'
  ),
  templateName: z.string().min(1).optional().describe(
    'Name for the copied template in the target account. If omitted, the tool auto-generates ' +
    'a unique name (`${sourceTemplateName} (copy YYYY-MM-DD HH:mm)`) — Rule.io requires ' +
    'template names to be unique within an account, so re-copying the same source campaign ' +
    'multiple times would otherwise fail with "Template with same name already exists".'
  ),
};
