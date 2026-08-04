import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('cross-account-list-brand-styles', {
    title: 'List Brand Styles (Cross-Account)',
    description:
      'Lists brand styles from a specific Rule.io account identified by its alias ' +
      '(e.g. "account_7076"). Returns brand-style metadata (id, name, is_default, ' +
      'created_at, updated_at) — not the full JSON with colours/fonts/links. Use this ' +
      'to discover available brand styles in a target account before copying templates ' +
      'or brand styles between accounts. Call `list-configured-accounts` first to find ' +
      'valid aliases.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const client = getRuleClient(config, args.alias);
      const styles = await client.brandStyles.list();
      return {
        content: [{ type: 'text', text: JSON.stringify(styles, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `List brand styles failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
