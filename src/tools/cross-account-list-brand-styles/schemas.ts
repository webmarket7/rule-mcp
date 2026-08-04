import { z } from 'zod';

export const inputSchemaShape = {
  alias: z.string().min(1).describe(
    'Account alias, e.g. "account_7076". Get the list of configured aliases from ' +
    '`list-configured-accounts` tool. The alias must be present in the .env as ' +
    '`RULECOM_API_KEY_ACCOUNT_<numeric_id>`.'
  ),
};
