import { McpServer, RegisteredPrompt } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompt(server: McpServer): RegisteredPrompt {
  return server.registerPrompt('preview-email-template', {
    title: 'Preview Email Template',
    description:
      'Render an existing Rule email template to HTML and save it to a local file so the ' +
      'user can open it in a browser. Optionally substitutes merge tags with a specific ' +
      "subscriber's field values.",
    argsSchema: {
      templateId: z.string().optional().describe(
        'Template ID to render. If omitted, Claude will ask the user.'
      ),
      subscriberId: z.string().optional().describe(
        'Optional subscriber ID. When provided, merge tags are substituted with that ' +
        "subscriber's field values. Omit to render with placeholder text."
      ),
    },
  }, (args) => {
    const gatherInputs = args.templateId
      ? ''
      : '0. Ask the user for the **Template ID** to preview, and an optional **Subscriber ID** ' +
        'for merge-tag substitution. Wait for their answer before proceeding.\n';

    const templateIdInstruction = args.templateId
      ? /^\d+$/.test(args.templateId)
        ? `Use template id \`${Number(args.templateId)}\`.`
        : `The user provided "${args.templateId}" — confirm it parses as a positive integer; ask the user for a numeric ID if not.`
      : 'Use the template ID the user provided in step 0.';

    const subscriberIdInstruction = args.subscriberId
      ? /^\d+$/.test(args.subscriberId)
        ? `Pass \`subscriberId: ${Number(args.subscriberId)}\` to render-email-template.`
        : `The user provided "${args.subscriberId}" — confirm it parses as a positive integer; ask if not.`
      : 'If the user provided a subscriber ID in step 0, pass it as `subscriberId`. Otherwise omit it.';

    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Preview a Rule email template by rendering it to HTML and saving the output locally.

Follow these steps in order:

${gatherInputs}1. ${templateIdInstruction}
2. ${subscriberIdInstruction}
3. Call \`render-email-template\` with the template ID (and optional subscriberId).
4. Write the returned HTML to a temp file with the Write tool. Use a path under \`/tmp/\` with a descriptive name including the template ID and timestamp, e.g. \`/tmp/rule-template-<id>-preview.html\`.
5. Return to the user:
   - The local file path
   - A reminder that they can open it with their browser (e.g. \`xdg-open <path>\` on Linux, \`open <path>\` on macOS)
   - Whether merge tags were substituted (subscriberId was passed) or shown as placeholders`,
        },
      }],
    };
  });
}
