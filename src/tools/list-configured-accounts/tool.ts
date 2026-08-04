import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpConfig } from '../../config.js';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('list-configured-accounts', {
    title: 'List Configured Accounts',
    description:
      'Lists Rule.io accounts configured for this MCP server via environment variables. ' +
      'Shows the primary account (RULECOM_API_KEY, used by all standard tools) and any ' +
      'additional accounts (RULECOM_API_KEY_ACCOUNT_<numeric_id>, used by cross-account ' +
      'tools). API keys are never returned — only aliases and metadata. Use this to ' +
      'discover which alias to pass to cross-account tools (e.g. `account_7076`).',
    inputSchema: inputSchemaShape,
  }, async () => {
    const additionalAccounts = [...config.accountKeys.keys()]
      .sort()
      .map((alias) => {
        const idPart = alias.replace(/^account_/, '');
        return {
          alias,
          note: `Set via RULECOM_API_KEY_ACCOUNT_${idPart}`,
        };
      });

    const payload = {
      primary: {
        configured: Boolean(config.apiKey),
        note: config.apiKey
          ? 'Set via RULECOM_API_KEY. Used by all standard (non-cross-account) tools.'
          : 'Not configured. Set RULECOM_API_KEY in .env to enable standard tools.',
      },
      additionalAccounts,
    };

    return {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    };
  });
}
