import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerPrompt as registerCreateEmailTemplatePrompt } from './create-email-template/index.js';
import { registerPrompt as registerCreateEmailCampaignPrompt } from './create-email-campaign/index.js';
import { registerPrompt as registerPreviewEmailTemplatePrompt } from './preview-email-template/index.js';
import { registerPrompt as registerEditEmailTemplatePrompt } from './edit-email-template/index.js';
import { registerPrompt as registerValidateRcmlOnlyPrompt } from './validate-rcml-only/index.js';

export function registerPrompts(server: McpServer): void {
  registerCreateEmailTemplatePrompt(server);
  registerCreateEmailCampaignPrompt(server);
  registerPreviewEmailTemplatePrompt(server);
  registerEditEmailTemplatePrompt(server);
  registerValidateRcmlOnlyPrompt(server);
}
