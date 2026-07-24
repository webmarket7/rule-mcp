import { McpServer, RegisteredPrompt } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompt(server: McpServer): RegisteredPrompt {
  return server.registerPrompt('edit-email-template', {
    title: 'Edit Email Template',
    description:
      'Edits an existing Rule email template in-place through a preview-then-confirm ' +
      'workflow. Fetches the current RCML, applies the user-described changes, renders an ' +
      'HTML preview via a temporary template, and waits for the user to confirm before ' +
      'overwriting the original. The original template is only modified after the user ' +
      'approves the preview — the temporary preview template is cleaned up automatically.',
    argsSchema: {
      templateId: z.string().optional().describe(
        'Template ID to edit. If omitted, Claude will ask the user.'
      ),
      changes: z.string().optional().describe(
        'Free-form description of the changes to make (copy edits, color swaps, new CTA, ' +
        'restructuring, etc.). If omitted, Claude will ask the user.'
      ),
    },
  }, (args) => {
    const missingInputs: string[] = [];
    if (!args.templateId) {
      missingInputs.push('**Template ID** — which template do you want to edit?');
    }
    if (!args.changes) {
      missingInputs.push('**Changes** — what should be changed? (copy, colors, layout, CTA, etc.)');
    }

    const gatherInputs = missingInputs.length
      ? `Before doing anything else, ask the user for the following and wait for their answers:\n${missingInputs.map((m) => `- ${m}`).join('\n')}`
      : '';

    const templateIdInstruction = args.templateId
      ? /^\d+$/.test(args.templateId)
        ? `Call \`get-email-template\` with \`id\` set to \`${Number(args.templateId)}\`.`
        : `The user provided template ID "${args.templateId}" — confirm it parses as a positive integer; ask the user for a numeric ID if not, then call \`get-email-template\` with it.`
      : 'Call `get-email-template` with the template ID the user provided in step 0.';

    const changesInstruction = args.changes
      ? `Apply these requested changes to the RCML: ${args.changes}`
      : 'Apply the changes the user described in step 0 to the RCML.';

    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Edit an existing Rule email template in-place. Use the preview-then-confirm workflow:
generate an HTML preview via a temporary template, wait for the user to approve, and only
then overwrite the original. The original template ID is preserved throughout — all
existing campaign / dynamic set links stay intact.

Follow these steps in order:

0. ${gatherInputs}
1. Read the \`email-rcml://generation-guide\` resource — use it as your reference throughout this workflow. Pay special attention to Section 3 (rc-head structure), Section 6 (canonical rc-head example), and rules 11–14 in Section 7.
2. ${templateIdInstruction} Save the returned template's original \`name\` (for logging) and its \`content\` field (this is the current RCML) into memory. Do NOT modify the fetched object in place — work on a copy.
3. Verify the returned template has \`messageType: "email"\`. If it does not (e.g. SMS template), stop and tell the user this prompt only handles email templates.
4. Make a working copy of the RCML from step 2. ${changesInstruction}

   **Analyze the requested changes and apply rules 12 and 14 from the guide.** Read the current \`rc-brand-style.id\` and \`rc-attributes\` in the working copy first, then decide the modification strategy:

   **Case A — Changes describe an explicit brand style switch** (e.g. "use brand style 'Playfair-Sharpie'", "switch to brand id 10443", "use the SDK brand"):
   - Call \`get-brand-style\` with the requested id or name.
   - Call \`brand-style-to-email-theme\` to derive the new theme.
   - **Regenerate the entire rc-head** from the new theme, following Section 6 of the guide (full canonical structure — new rc-brand-style id, rc-attributes with fresh tag defaults / rc-class declarations / rc-social / rc-brand-color / typography classes, rc-preview, rc-plain-text, rc-font entries).
   - Do NOT change \`is_default\` of any brand style in the account. The old brand style stays as-is; only this template's rc-brand-style id changes.
   - The rc-body content remains unchanged (all rc-class references in body will resolve against the new head).

   **Case B — Changes EXPLICITLY ask to create a new brand style** (per rule 14 in the guide, scenario B). Trigger phrases must include one of: "create a new brand style", "make a brand style", "add a brand style", "create a palette" (or obvious synonyms). Custom colors alone without an explicit "create brand style" phrase belong in Case C, not here.
   - Call \`create-brand-style\` with the colors. **NEVER pass \`isDefault: true\`** — the account default must never change automatically.
   - Then proceed as Case A using the newly-created brand style id.

   **Case C — Style tweaks without brand style mention** (e.g. "make the button red", "use Verdana for headings", "change section background"):
   - Keep the existing \`rc-brand-style.id\` untouched.
   - Apply rule 12 (inline vs global scope) to decide where the change goes:
     - "All buttons ..." / "All headings ..." / whole-template scope → modify the corresponding \`rc-class\` or tag default inside \`rc-attributes\` (global).
     - "The button in section X ..." / "The second heading ..." / template has only one such element → add inline attributes on that specific element in rc-body (do NOT touch rc-head).

   **Case D — Content changes only** (copy edits, new blocks, restructuring without style requests):
   - Keep rc-head completely unchanged.
   - Modify only rc-body per the user's description.

   **After the case-based modifications, verify rc-head integrity:**
   - It MUST have \`rc-attributes\` as a child. Older templates may have empty \`rc-head\` — if so, insert the full canonical structure from Section 6 populated with the current brand style's theme (call \`get-brand-style\` with the current id and \`brand-style-to-email-theme\` if needed).
   - For any \`rc-image\` element the user adds without a URL, use \`https://app.rule.io/img/editor/image.png\` (rule 13).

5. Call \`generate-email-rcml-doc\` with the modified RCML (theme: {} — reuse the theme already applied inside the RCML). If it returns validation errors, fix the RCML and call it again — repeat until you receive a valid document.
6. Create a temporary preview template so you can render it. Call \`create-email-template\` with:
   - \`name\` — set to \`\`__preview_<originalTemplateId>_<timestamp>\`\` where <timestamp> is a short unique suffix (e.g. seconds since epoch or an incrementing counter). This makes preview templates easy to identify and clean up if something goes wrong.
   - \`rcml\` — the validated RCML from step 5.
   Save the returned template \`id\` as \`previewTemplateId\`.
7. Call \`render-email-template\` with \`id\` set to \`previewTemplateId\`. This returns the fully rendered HTML.
8. Write the HTML to a local file using the Write tool. Use path \`/tmp/rule-template-<originalTemplateId>-preview.html\`. Make sure to include the FULL HTML string returned by render-email-template — do NOT truncate.
9. Present to the user:
   - The local file path (\`/tmp/rule-template-<originalTemplateId>-preview.html\`).
   - A reminder that they can open it with their browser (\`xdg-open <path>\` on Linux, \`open <path>\` on macOS).
   - A brief summary of what changes you applied.
   - Ask this exact three-way question: **"Open the file in your browser to preview. Then reply with one of: **apply** (overwrite the original template with these changes), **revise** (describe what to change instead), or **cancel** (discard everything, original stays as-is).**"
10. Wait for the user's reply. Handle each branch:

   **Branch A — user replies "apply" or something equivalent (yes / confirm / save / ok):**
     a. Call \`update-email-template\` with:
        - \`id\` set to the ORIGINAL templateId (not previewTemplateId).
        - \`rcml\` set to the validated RCML from step 5.
        - Do NOT pass \`name\` — keep the original name.
     b. Call \`delete-email-template\` with \`id: previewTemplateId\` to clean up the temporary template.
     c. Delete the preview HTML file with the Write tool (or note its location for the user).
     d. Return to the user: "Template <originalTemplateId> updated. Preview template <previewTemplateId> deleted." Include the summary of applied changes.

   **Branch B — user replies "revise" with new instructions:**
     a. Extract the new change instructions from their reply.
     b. Return to step 4 with those new instructions. Reuse the ORIGINAL RCML from step 2 as the starting point (not the previously-modified copy) — each revision cycle starts fresh from the original.
     c. Before starting the new cycle, call \`delete-email-template\` with the previous \`previewTemplateId\` to avoid accumulating preview templates.

   **Branch C — user replies "cancel" or something equivalent (no / discard / abort):**
     a. Call \`delete-email-template\` with \`id: previewTemplateId\` to remove the temporary template.
     b. Delete the preview HTML file.
     c. Return to the user: "Cancelled. Template <originalTemplateId> is unchanged."

11. IMPORTANT — cleanup guarantee: if ANYTHING fails between step 6 (creating previewTemplateId) and step 10 (user confirmation), you MUST call \`delete-email-template\` with \`id: previewTemplateId\` so it does not stay orphaned in the account. If \`delete-email-template\` itself also fails, tell the user the previewTemplateId explicitly so they can clean it up manually in the dashboard.

12. Never call \`update-email-template\` for the original before step 10a. The user has to approve the preview first. If you skip step 10, this prompt has failed its purpose.`,
        },
      }],
    };
  });
}
