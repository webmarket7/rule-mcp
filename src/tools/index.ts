import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RuleClient } from '@rule/sdk';

import { McpConfig } from '../config.js';

import { registerTool as registerGenerateEmailThemeTool } from './generate-email-theme/index.js';
import { registerTool as registerGetBrandStyleTool } from './get-brand-style/index.js';
import { registerTool as registerBrandStyleToEmailThemeTool } from './brand-style-to-email-theme/index.js';
import { registerTool as registerModifyEmailThemeTool } from './modify-email-theme/index.js';
import { registerTool as registerGenerateEmailRcmlDocTool } from './generate-email-rcml-doc/index.js';
import { registerTool as registerCreateEmailTemplateTool } from './create-email-template/index.js';
import { registerTool as registerUpdateEmailTemplateTool } from './update-email-template/index.js';
import { registerTool as registerDeleteEmailTemplateTool } from './delete-email-template/index.js';
import { registerTool as registerGetEmailTemplateTool } from './get-email-template/index.js';
import { registerTool as registerCreateBrandStyleTool } from './create-brand-style/index.js';
import { registerTool as registerRenderEmailTemplateTool } from './render-email-template/index.js';
import { registerTool as registerCreateCampaignTool } from './create-campaign/index.js';
import { registerTool as registerCreateEmailMessageTool } from './create-email-message/index.js';
import { registerTool as registerCreateDynamicSetTool } from './create-dynamic-set/index.js';
import { registerTool as registerCreateDefaultEmailCampaignTool } from './create-default-email-campaign/index.js';

import { registerTool as registerListConfiguredAccountsTool } from './list-configured-accounts/index.js';
import { registerTool as registerCrossAccountListBrandStylesTool } from './cross-account-list-brand-styles/index.js';
import { registerTool as registerCrossAccountCopyBrandStyleTool } from './cross-account-copy-brand-style/index.js';
import { registerTool as registerCrossAccountCopyTemplatePlanTool } from './cross-account-copy-template-plan/index.js';
import { registerTool as registerCrossAccountCopyTemplateApplyTool } from './cross-account-copy-template-apply/index.js';
import { registerTool as registerRebrandTemplateTool } from './rebrand-template/index.js';
import { registerTool as registerCrossAccountCopyCampaignTool } from './cross-account-copy-campaign/index.js';


export function registerTools(server: McpServer, ruleClient: RuleClient, config: McpConfig): void {
  registerGenerateEmailThemeTool(server, ruleClient);
  registerGetBrandStyleTool(server, ruleClient);
  registerBrandStyleToEmailThemeTool(server, ruleClient);
  registerModifyEmailThemeTool(server, ruleClient);
  registerGenerateEmailRcmlDocTool(server, ruleClient);
  registerCreateEmailTemplateTool(server, ruleClient);
  registerUpdateEmailTemplateTool(server, ruleClient);
  registerDeleteEmailTemplateTool(server, ruleClient);
  registerGetEmailTemplateTool(server, ruleClient);
  registerCreateBrandStyleTool(server, ruleClient);
  registerRenderEmailTemplateTool(server, ruleClient);
  registerCreateCampaignTool(server, ruleClient);
  registerCreateEmailMessageTool(server, ruleClient);
  registerCreateDynamicSetTool(server, ruleClient);
  registerCreateDefaultEmailCampaignTool(server, ruleClient);

  registerListConfiguredAccountsTool(server, config);
  registerCrossAccountListBrandStylesTool(server, config);
  registerCrossAccountCopyBrandStyleTool(server, config);
  registerCrossAccountCopyTemplatePlanTool(server, config);
  registerCrossAccountCopyTemplateApplyTool(server, config);
  registerRebrandTemplateTool(server, config);
  registerCrossAccountCopyCampaignTool(server, config);
}
