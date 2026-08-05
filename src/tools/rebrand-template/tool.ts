import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { rebrandTemplate } from './rebrand.js';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('rebrand-template', {
    title: 'Rebrand Email Template',
    description:
      'Regenerates the `rc-head` of an existing email template using a brand style, so ' +
      'the editor "Style" tab reflects the target brand instead of showing "Custom". ' +
      'Under the hood it converts the brand style into an EmailTheme and calls ' +
      'applyTheme() with upsert semantics — colours, brand-color classes, font-style ' +
      'classes, logo class, social overlays, and `rc-brand-style.id` in the head are ' +
      'all updated to match the chosen brand style. Body content is preserved.\n\n' +
      'If `brandStyleId` is omitted, the current `rc-brand-style.id` inside the head ' +
      'is used — handy after a brand style itself was edited and existing templates ' +
      'need to catch up. Pass an explicit `brandStyleId` to switch brands.\n\n' +
      'Use `dryRun: true` to preview the rebranded RCML in the response without ' +
      'overwriting the template. Use `alias` to target a specific configured account ' +
      '(defaults to the primary account).',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const client = getRuleClient(config, args.alias);
      const result = await rebrandTemplate({
        client,
        templateId: args.templateId,
        brandStyleId: args.brandStyleId,
        dryRun: args.dryRun,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Rebrand failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
