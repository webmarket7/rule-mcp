import { z } from 'zod';

export const inputSchemaShape = {
  action: z.enum(['use-default', 'copy-bs', 'update-bs', 'create-new-bs', 'cancel']).describe(
    'Follow-up action chosen by the user based on the plan\'s scenario:\n' +
    '- "use-default" (scenario A): link the target account\'s default brand style to the template.\n' +
    '- "copy-bs" (scenario A): create a new brand style in target from the source, then link it.\n' +
    '- "update-bs" (scenario B2): overwrite the matched target brand style with source colours/fonts, then link it.\n' +
    '- "create-new-bs" (scenario B2): create a new brand style in target with source colours/fonts (name + " (copy)"), then link it.\n' +
    '- "cancel" (any scenario): delete the copied template from the target account.'
  ),
  targetAlias: z.string().min(1).describe(
    'Account alias where the copied template lives, e.g. "account_7391".'
  ),
  targetTemplateId: z.number().int().positive().describe(
    'ID of the copied template in the target account (returned by cross-account-copy-template-plan).'
  ),
  sourceAlias: z.string().min(1).optional().describe(
    'Source account alias. Required for actions "copy-bs", "update-bs", "create-new-bs".'
  ),
  sourceBrandStyleId: z.number().int().positive().optional().describe(
    'Source brand style ID. Required for actions "copy-bs", "update-bs", "create-new-bs".'
  ),
  targetBrandStyleId: z.number().int().positive().optional().describe(
    'Existing target brand style ID (from plan scenario B2). Required for action "update-bs".'
  ),
};
