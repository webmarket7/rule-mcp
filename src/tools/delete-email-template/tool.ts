import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RuleClient } from '@rulecom/sdk';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, ruleClient: RuleClient): RegisteredTool {
  return server.registerTool('delete-email-template', {
    title: 'Delete Email Template',
    description:
      'Permanently deletes an email template from Rule by ID. Useful for cleanup of ' +
      'temporary preview templates created by the edit workflow, or for removing outdated ' +
      'templates. This action cannot be undone — the template is removed from the account. ' +
      'Any dynamic sets pointing at this template should be reassigned or deleted first, ' +
      'otherwise campaigns using them may break.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      await ruleClient.templates.delete(args.id);
      return {
        content: [{ type: 'text', text: `Template ${args.id} deleted.` }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Template deletion failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
