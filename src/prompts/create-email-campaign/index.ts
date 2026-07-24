import { McpServer, RegisteredPrompt } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompt(server: McpServer): RegisteredPrompt {
  return server.registerPrompt('create-email-campaign', {
    title: 'Create Email Campaign',
    description:
      'Full workflow: gather campaign details → resolve brand style (existing or new) → ' +
      'derive email theme → generate RCML with the full canonical rc-head → validate → ' +
      'create default email campaign (campaign + message + template + dynamic set in one ' +
      'atomic call) → return summary. Claude will ask the user for required details ' +
      '(campaign name, subject, sender, description, links) before starting.',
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
        ? `The user explicitly requested brand style with id \`${Number(args.brandStyleId)}\`. Call \`get-brand-style\` with \`id\` set to \`${Number(args.brandStyleId)}\`.`
        : `The user explicitly requested brand style "${args.brandStyleId}". Call \`get-brand-style\` with \`name\` set to \`"${args.brandStyleId}"\`.`
      : 'You must NOT call \`create-brand-style\` in this workflow. Brand-style creation is only available as a separate user-invoked command (\`/mcp__rule-mcp__create-brand-style\`) and is out of scope for this campaign creation. Decide the brand style to use with only these three scenarios:\n' +
        '   - **A. Named existing brand style** ("use brand style 42" / "use SDK brand" / "with the Playfair-Sharpie brand") → call `get-brand-style` with that id or name.\n' +
        '   - **B. Custom colors mentioned without naming a brand** (any hex codes like #22C55E, or phrases like "primary green", "use these colors: X, Y", "make the button red") → call `get-brand-style` with no arguments to fetch the account default. Then apply the mentioned colors per rule 12 (inline on individual elements, or global overrides in `rc-attributes`) during RCML generation in step 4. The `rc-brand-style` id in rc-head stays as the account default. Do NOT ask the user for a choice, do NOT list brand style options, do NOT reference brand styles from prior sessions.\n' +
        '   - **C. Nothing mentioned about brand or colors** → call `get-brand-style` with no arguments (account default), generate rc-head fully from its theme, no overrides.\n' +
        '   Never call `create-brand-style` from this workflow, regardless of what colors the user mentions. Even if the user\'s intent seems close to "these colors form a new brand", stay in scenario B — colors become template overrides, not a new brand style. If the user genuinely wants a new brand style, they must invoke `/mcp__rule-mcp__create-brand-style` separately, then reference the new id here via scenario A.\n' +
        '   **This restriction applies to plans and proposals as well as execution.** If you propose a plan before acting (e.g. per a "no autonomous actions" preference), do NOT include `create-brand-style` as any step in that plan. Replace "1. create-brand-style ..." with "1. get-brand-style (no arguments) + apply the user\'s colors as overrides per rule 12".';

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
1. Read the \`email-rcml://generation-guide\` resource — use it as your reference throughout this workflow. Pay special attention to Section 3 (rc-head structure), Section 6 (canonical rc-head example), and rules 11–14 in Section 7.
2. ${brandStyleStep}
3. Call \`brand-style-to-email-theme\` with the brand style JSON from step 2 to derive the email theme.
3a. If the user provided any product or content URLs (in their original request or in the links they supplied), use WebFetch on each URL to extract:
    - Product image URLs — use these as \`src\` on \`rc-image\` elements so subscribers can see the product.
    - Product name, description, key features, and pricing — use this to write accurate copy.
    - Any other content relevant to the email.
    Do this before writing any RCML. If a page contains multiple product images, pick the best one or two for the email layout.
    For any \`rc-image\` element where no user-provided URL is available, use \`https://app.rule.io/img/editor/image.png\` as the placeholder \`src\` (per rule 13 in the guide) — never leave \`src\` empty for an image element.
4. Using the generation guide from step 1, the brand style from step 2, and the theme from step 3, generate a complete \`RcmlDocument\` JSON. ${linksInstruction}

   **rc-head is critical.** Follow Section 6 of the guide exactly for the canonical \`rc-head\` shape. It must contain the full canonical structure — \`rc-brand-style\` with the id from step 2, \`rc-attributes\` with all required children (tag defaults for \`rc-body\` / \`rc-section\` / \`rc-button\`, then \`rc-class name="rcml-logo-style"\`, \`rc-social\` with 6 elements, \`rc-class name="rcml-brand-color"\`, and all typography classes rcml-p-style / rcml-h1-style through rcml-h4-style / rcml-label-style), \`rc-preview\`, \`rc-plain-text\`, and \`rc-font\` entries for each custom web font. Populate every value from the theme object returned in step 3. An empty or partial rc-head crashes editor v6 with \`No attributes node found in head\`.

   **rc-body content.** Fill blocks according to the user's description. Apply rule 12 (inline vs global style choice) whenever the user requests style deviations:
   - "All buttons should be green" / "All headings in Arial" → modify the corresponding class or tag default inside \`rc-attributes\` (global change).
   - "The button in section X should be green" / "The second heading in Verdana" → add inline attributes on that specific element only; do not change head.
   - Template has only one element of that type → inline on that element.

5. Call \`generate-email-rcml-doc\` with your RCML and \`{}\` as the theme argument (per rule 15 in the guide). If it returns validation errors, fix the RCML and call it again — repeat until you receive a valid document.
6. Call \`create-default-email-campaign\` with:
   - \`brandStyleId\` — the numeric \`id\` field from the brand style object returned in step 2. This value is already known once step 2 has run; do NOT stop to ask the user for it. In scenarios B and C the id is the account default's id (returned by \`get-brand-style\` with no arguments), and the user's colors were applied as overrides during step 4 — the id stays as-is.
   - \`name\` — the campaign name the user provided.
   - \`message\`: \`{ subject, fromName, fromEmail }\` from the user's inputs (omit fields the user skipped).
   - \`template\`: \`{ name: <template name the user provided>, content: <validated RCML from step 5> }\`.
   This creates the campaign, message, template, and dynamic set atomically. Note the returned campaignId, messageId, templateId, and dynamicSetId.
7. Return a summary to the user: campaign ID, message ID, template ID, and dynamic set ID.`,
        },
      }],
    };
  });
}
