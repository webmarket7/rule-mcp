import { McpServer, RegisteredPrompt } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompt(server: McpServer): RegisteredPrompt {
  return server.registerPrompt('create-email-campaign', {
    title: 'Create Email Campaign',
    description:
      'Full workflow: gather campaign details → fetch brand style → derive email theme → ' +
      'generate and validate RCML → create default email campaign (campaign + message + ' +
      'template + dynamic set in one atomic call) → return summary. Claude will ask the user ' +
      'for required details (campaign name, subject, sender, description, links) before starting.',
    argsSchema: {
      request: z.string().optional().describe(
        'Free-form description of the campaign to create. Used as context when gathering required inputs from the user.'
      ),
      brandStyleId: z.string().optional().describe(
        'Brand style ID (numeric) or name. Omit to use the account default.'
      ),
      links: z.string().optional().describe(
        'URLs for interactive elements — e.g. "CTA button: https://app.example.com/dashboard, ' +
        'Twitter: https://x.com/example". If omitted, Claude will ask the user.'
      ),
    },
  }, (args) => {
    const requestContext = args.request
      ? `\nThe user's original request was: "${args.request}" — use this as context when suggesting values for the fields below.`
      : '';

    const linksQuestion = args.links
      ? ''
      : '\n- **Links** (optional) — Product page or content URLs. These will be fetched to extract images and copy, and used as CTA link destinations. They can skip this if they don\'t have them yet.';

    const gatherInputs =
      `Before doing anything else, ask the user for the following and wait for their answers:\n` +
      `- **Campaign name** — what should this campaign be called in Rule?\n` +
      `- **Template name** — what should the email template be called? (can be the same as campaign name)\n` +
      `- **Email subject** — the subject line recipients will see\n` +
      `- **From name** (optional) — sender display name, e.g. "Jane from Acme"\n` +
      `- **From email** (optional) — sender email address\n` +
      `- **Description** — what is this email for, and what should it contain?` +
      linksQuestion +
      requestContext;

    const brandStyleStep = args.brandStyleId
      ? /^\d+$/.test(args.brandStyleId)
        ? `Call \`get-brand-style\` with \`id\` set to \`${Number(args.brandStyleId)}\`.`
        : `Call \`get-brand-style\` with \`name\` set to \`"${args.brandStyleId}"\`.`
      : 'Inspect the user\'s request from step 0. If they specified custom colors (any hex codes like #A988D5, or terms like "primary color", "background color", "accent color") AND did NOT reference an existing brand style by id or name, you MUST create a dedicated brand style for these colors FIRST — do NOT fall back to `modify-email-theme` on the default brand style.\n' +
        '   - Call `create-brand-style` with:\n' +
        '     - `name` — derive a descriptive name from the campaign, e.g. "<campaignName> — palette"\n' +
        '     - `accentColor` — the user\'s primary/CTA color (maps to Primary in the email theme)\n' +
        '     - `brandColor` — the user\'s secondary/accent color (maps to Secondary)\n' +
        '     - `lightColor` — the user\'s body/content-area background color (maps to Body)\n' +
        '     - `sideColor` — the user\'s canvas/outer background color (maps to Background)\n' +
        '     - `darkColor` — the user\'s text color\n' +
        '     Only include the fields the user actually specified — omit slots they did not mention.\n' +
        '   - Then call `get-brand-style` with `id` set to the newly-created brand style\'s `id` field. Use the returned brand style for the theme derivation in step 3.\n' +
        '   - Do NOT call `modify-email-theme` for these colors afterwards — the theme derived in step 3 will already contain them because it comes from the new brand style. Overriding colors on top of a mismatched brandStyleId is what causes the campaign editor to show a white screen.\n' +
        '   Otherwise, if no custom colors were requested, call `get-brand-style` with no arguments to fetch the default brand style.';

    const linksInstruction = args.links
      ? `The following URLs have been provided for interactive elements — use them when setting \`href\` attributes:\n${args.links}`
      : 'Use the links provided by the user in step 0. If they skipped links, omit `href` attributes.';

    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Create a complete Rule email campaign for the user.

Follow these steps in order:

0. ${gatherInputs}
1. Read the \`email-rcml://generation-guide\` resource — use it as your reference for all RCML structure and element rules throughout this workflow.
2. ${brandStyleStep}
3. Call \`brand-style-to-email-theme\` with the brand style JSON from step 2 to derive the email theme.
3a. If the user provided any product or content URLs (in their original request or in the links they supplied), use WebFetch on each URL to extract:
    - Product image URLs — use these as \`src\` on \`rc-image\` elements so subscribers can see the product
    - Product name, description, key features, and pricing — use this to write accurate copy
    - Any other content relevant to the email
    Do this before writing any RCML. If a page contains multiple product images, pick the best one or two for the email layout.
    If no URLs were provided, or fetching did not yield usable image URLs, use \`https://app.rule.io/img/editor/image.png\` as the \`src\` for any \`rc-image\` elements — never omit images from the layout just because real URLs are unavailable.
4. Using the generation guide from step 1, the theme from step 3, and any content fetched in step 3a, generate an \`RcmlDocument\` JSON that matches the description provided by the user. ${linksInstruction}
5. Call \`generate-email-rcml-doc\` with your RCML and the theme. If it returns validation errors, fix the RCML and call it again — repeat until you receive a valid document.
6. Call \`create-default-email-campaign\` with:
   - \`brandStyleId\` — the numeric \`id\` field from the brand style object returned in step 2
   - \`name\` — the campaign name the user provided
   - \`message\`: \`{ subject, fromName, fromEmail }\` from the user's inputs (omit fields the user skipped)
   - \`template\`: \`{ name: <template name the user provided>, content: <validated RCML from step 5> }\`
   This creates the campaign, message, template, and dynamic set atomically. Note the returned campaignId, messageId, templateId, and dynamicSetId.
7. Return a summary to the user: campaign ID, message ID, template ID, and dynamic set ID.`,
        },
      }],
    };
  });
}
