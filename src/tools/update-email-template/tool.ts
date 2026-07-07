import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { safeValidateEmailTemplate } from '@rulecom/sdk';
import type { RuleClient, RcmlDocument } from '@rulecom/sdk';
import { inputSchemaShape } from './schemas.js';

export function registerTool(server: McpServer, ruleClient: RuleClient): RegisteredTool {
  return server.registerTool('update-email-template', {
    title: 'Update Email Template',
    description:
      'Updates an existing email template in Rule in-place. Preserves the template ID and ' +
      'all attached dynamic sets / campaign links. Pass `rcml` to replace the content, ' +
      '`name` to rename, or both. Fields you omit are left unchanged.\n\n' +
      'When updating content, call generate-email-rcml-doc first to apply the theme and ' +
      'confirm the RCML is valid, then pass the validated document as `rcml`.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    const payload: { name?: string; content?: RcmlDocument } = {};

    if (args.rcml !== undefined) {
      let rcmlDoc: RcmlDocument;
      try {
        rcmlDoc = JSON.parse(args.rcml) as RcmlDocument;
      } catch {
        return {
          content: [{ type: 'text', text: 'Invalid RCML: could not parse as JSON.' }],
          isError: true,
        };
      }

      const validation = safeValidateEmailTemplate(rcmlDoc);
      if (!validation.success) {
        const errorList = validation.errors
          .map((e) => `  - ${e.path || '(root)'}: [${e.code}] ${e.message}`)
          .join('\n');
        return {
          content: [{
            type: 'text',
            text: `RCML validation failed. Call generate-email-rcml-doc to fix these errors:\n${errorList}`,
          }],
          isError: true,
        };
      }

      payload.content = rcmlDoc;
    }

    if (args.name !== undefined) {
      payload.name = args.name;
    }

    if (payload.content === undefined && payload.name === undefined) {
      return {
        content: [{
          type: 'text',
          text: 'Nothing to update. Provide `rcml`, `name`, or both.',
        }],
        isError: true,
      };
    }

    try {
      const response = await ruleClient.templates.updateEmailTemplate(args.id, payload);
      return {
        content: [{ type: 'text', text: JSON.stringify(response, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Template update failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
