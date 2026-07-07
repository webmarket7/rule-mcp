import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RuleClient } from '@rulecom/sdk';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, ruleClient: RuleClient): RegisteredTool {
  return server.registerTool('get-email-template', {
    title: 'Get Email Template',
    description:
      'Fetches a Rule template by ID and returns its full JSON, including the stored RCML ' +
      'document in the `content` field. Use this to inspect, edit, clone, or re-publish an ' +
      'existing template — feed the returned `content` back into generate-email-rcml-doc or ' +
      'create-email-template after applying changes.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const template = await ruleClient.templates.get(args.id);
      if (template === null) {
        return {
          content: [{ type: 'text', text: `Template not found (id: ${args.id})` }],
          isError: true,
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(template, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Get template failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
