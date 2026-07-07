import { McpServer, RegisteredPrompt } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompt(server: McpServer): RegisteredPrompt {
  return server.registerPrompt('validate-rcml-only', {
    title: 'Validate RCML Only',
    description:
      'Validate an RcmlDocument without creating or modifying any Rule template. Useful ' +
      'for checking hand-authored or AI-generated RCML before publishing, or iterating on ' +
      'an RCML draft until it passes validation. Does not call any write endpoints.',
    argsSchema: {
      rcml: z.string().optional().describe(
        'RcmlDocument JSON to validate. If omitted, Claude will ask the user to paste or ' +
        'describe it.'
      ),
      brandStyleId: z.string().optional().describe(
        'Brand style ID or name to derive a theme from before validation. Omit to use ' +
        'theme defaults from the email-theme://defaults resource.'
      ),
    },
  }, (args) => {
    const gatherInputs = args.rcml
      ? ''
      : '0. Ask the user for the RCML to validate. They can paste an `RcmlDocument` JSON ' +
        'directly, or describe what they want and you generate it first. Also confirm ' +
        'whether they want a brand-style-derived theme or the defaults. Wait for their ' +
        'answer before proceeding.\n';

    const rcmlSource = args.rcml
      ? 'Use the RCML the user provided as the prompt argument.'
      : 'Use the RCML the user provided (or that you generated for them) in step 0.';

    const themeStep = args.brandStyleId
      ? /^\d+$/.test(args.brandStyleId)
        ? `Call \`get-brand-style\` with \`id\` set to \`${Number(args.brandStyleId)}\`, then \`brand-style-to-email-theme\` to derive a theme.`
        : `Call \`get-brand-style\` with \`name\` set to \`"${args.brandStyleId}"\`, then \`brand-style-to-email-theme\` to derive a theme.`
      : 'Read the `email-theme://defaults` resource and construct a default theme object from it. (No brand style was requested, so we validate against the documented defaults.)';

    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Validate an RCML document without publishing it to Rule.

Follow these steps in order:

${gatherInputs}1. Read the \`email-rcml://generation-guide\` resource — use it as your reference for all RCML structure and element rules.
2. ${rcmlSource}
3. ${themeStep}
4. Call \`generate-email-rcml-doc\` with the RCML and the theme.
   - If the response contains \`valid: false\`, present the validation errors to the user in a readable format (path, code, message for each), explain what each error means in plain language, and suggest specific fixes. Then ask if they want you to apply the fixes and re-validate.
   - If validation succeeds, present a short summary: how many sections, columns, content elements (images, buttons, text blocks) the document contains, and confirm it is ready to be published with \`create-email-template\`.
5. Do NOT call \`create-email-template\` automatically. This prompt is validation-only. If the user explicitly asks to publish after validation passes, then call it with a name they provide.`,
        },
      }],
    };
  });
}
