import { RuleClient } from '@rule/sdk';
import { McpConfig } from './config.js';


export const createRuleClient = (config: McpConfig): RuleClient => {
  return new RuleClient({ apiKey: config.apiKey });
};

/**
 * Get a RuleClient for a specific account alias. Used by cross-account tools.
 * When alias is undefined, returns a client for the primary account (RULECOM_API_KEY).
 * When alias is provided, looks up the corresponding key in config.accountKeys.
 * Throws if the alias is not configured in .env.
 */
export const getRuleClient = (config: McpConfig, alias?: string): RuleClient => {
  if (!alias) {
    return new RuleClient({ apiKey: config.apiKey });
  }
  const key = config.accountKeys.get(alias);
  if (!key) {
    const available = [...config.accountKeys.keys()].sort();
    throw new Error(
      `Account alias '${alias}' is not configured. Available aliases: ${
        available.length > 0 ? available.join(', ') : '(none — add RULECOM_API_KEY_ACCOUNT_<id> to .env)'
      }`
    );
  }
  return new RuleClient({ apiKey: key });
};
