import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  applyTheme,
  emailThemeFromBrandStyle,
  type CampaignSendoutType,
  type EmailCampaignMessage,
  type RcmlDocument,
  type SmsCampaignMessage,
  type SmsDocument,
} from '@rule/sdk';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { inputSchemaShape } from './schemas.js';

const hasValue = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined && v !== '';

function formatTimestampSuffix(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('cross-account-copy-campaign', {
    title: 'Copy Campaign (Cross-Account)',
    description:
      'Copies a full campaign (email or SMS) from one Rule.io account to another — the ' +
      'campaign, its first message, the attached template, and the linking dynamic set. ' +
      'Both accounts must be configured in .env (use `list-configured-accounts`).\n\n' +
      'Campaign type is detected from source (`messageType.key`): `email` uses the email ' +
      'flow (subject/preheader/from/UTM + RCML template with optional rebrand), while ' +
      '`text_message`/`sms` uses the SMS flow (UTM only + SmsDocument template, no rebrand ' +
      'because SMS templates have no brand style).\n\n' +
      'What is NOT copied: recipient segments/tags/subscribers (they belong to the target ' +
      'account\'s data model), sendout schedule, and additional messages beyond the first ' +
      '(single-message support only for now). The copied campaign is created in draft ' +
      'state — nothing is scheduled or sent.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const sourceClient = getRuleClient(config, args.sourceAlias);
      const targetClient = getRuleClient(config, args.targetAlias);

      const sourceCampaign = await sourceClient.campaigns.get(args.sourceCampaignId);
      if (!sourceCampaign) {
        return {
          content: [{ type: 'text', text: `Source campaign ${args.sourceCampaignId} not found in ${args.sourceAlias}.` }],
          isError: true,
        };
      }

      const messageTypeKey = sourceCampaign.messageType?.key?.toLowerCase();
      const isEmail = messageTypeKey === 'email';
      const isSms = messageTypeKey === 'sms' || messageTypeKey === 'text_message';
      if (!isEmail && !isSms) {
        return {
          content: [{
            type: 'text',
            text: `Source campaign ${args.sourceCampaignId} has unsupported messageType='${messageTypeKey ?? 'unknown'}'. Only 'email' and 'sms'/'text_message' are supported.`,
          }],
          isError: true,
        };
      }

      const sourceMessages = await sourceClient.messages.listCampaignMessages(args.sourceCampaignId);
      const firstMessageSummary = sourceMessages[0];
      if (!firstMessageSummary?.id) {
        return {
          content: [{ type: 'text', text: `Source campaign ${args.sourceCampaignId} has no messages to copy.` }],
          isError: true,
        };
      }
      const totalMessages = sourceMessages.length;
      const fullMessage = await sourceClient.messages.get(firstMessageSummary.id);
      const firstMessage = fullMessage ?? firstMessageSummary;

      const sourceDynamicSets = await sourceClient.dynamicSets.listDynamicSets(firstMessageSummary.id);
      const firstDynamicSet = sourceDynamicSets[0];
      if (!firstDynamicSet?.templateId) {
        return {
          content: [{ type: 'text', text: `Source message ${firstMessageSummary.id} has no dynamic set with a linked template.` }],
          isError: true,
        };
      }
      const sourceTemplate = await sourceClient.templates.get(firstDynamicSet.templateId);
      if (!sourceTemplate || !sourceTemplate.content) {
        return {
          content: [{ type: 'text', text: `Source template ${firstDynamicSet.templateId} not found or empty.` }],
          isError: true,
        };
      }

      const expectedTemplateType = isEmail ? 'email' : 'text_message';
      if (sourceTemplate.messageType !== expectedTemplateType) {
        return {
          content: [{
            type: 'text',
            text: `Source template ${firstDynamicSet.templateId} has messageType='${sourceTemplate.messageType}', but campaign expects '${expectedTemplateType}'.`,
          }],
          isError: true,
        };
      }

      const campaignName = args.newName ?? sourceCampaign.name;
      const sendoutKey = sourceCampaign.sendoutType?.key;
      const sendoutType: CampaignSendoutType | undefined =
        sendoutKey === 'marketing' || sendoutKey === 'transactional' ? sendoutKey : undefined;

      const notes: string[] = [];
      if (totalMessages > 1) {
        notes.push(
          `Source campaign has ${totalMessages} messages — only the first message was copied. Multi-message support is not implemented yet.`,
        );
      }
      if (!fullMessage) {
        notes.push(
          `messages.get(${firstMessageSummary.id}) returned null; fell back to summary from listCampaignMessages — some fields may be missing.`,
        );
      }

      // ── SMS flow ────────────────────────────────────────────────────────────
      if (isSms) {
        const smsMessage = firstMessage as SmsCampaignMessage;
        const createdCampaign = await targetClient.campaigns.createSmsCampaign({
          name: campaignName,
          ...(sendoutType ? { sendoutType } : {}),
        });
        if (!createdCampaign.id) {
          return {
            content: [{ type: 'text', text: 'Failed to create target SMS campaign (no id returned).' }],
            isError: true,
          };
        }

        const createdMessage = await targetClient.messages.createSmsCampaignMessage(createdCampaign.id, {
          ...(hasValue(smsMessage.utmCampaign) ? { utmCampaign: smsMessage.utmCampaign } : {}),
          ...(hasValue(smsMessage.utmTerm) ? { utmTerm: smsMessage.utmTerm } : {}),
        });
        if (!createdMessage.id) {
          return {
            content: [{ type: 'text', text: 'Failed to create target SMS message (no id returned).' }],
            isError: true,
          };
        }

        const templateNameToUse = args.templateName
          ?? `${sourceTemplate.name} (copy ${formatTimestampSuffix(new Date())})`;
        const createdTemplate = await targetClient.templates.createSmsTemplate({
          name: templateNameToUse,
          content: sourceTemplate.content as SmsDocument,
        });
        if (!createdTemplate.id) {
          return {
            content: [{ type: 'text', text: 'Failed to create target SMS template (no id returned).' }],
            isError: true,
          };
        }

        const createdDynamicSet = await targetClient.dynamicSets.create({
          messageId: createdMessage.id,
          templateId: createdTemplate.id,
          ...(firstDynamicSet.name ? { name: firstDynamicSet.name } : {}),
        });

        const result = {
          sourceAccount: args.sourceAlias,
          sourceCampaignId: args.sourceCampaignId,
          sourceCampaignName: sourceCampaign.name,
          sourceMessageType: 'sms',
          targetAccount: args.targetAlias,
          sourceMessageSnapshot: {
            utmCampaign: smsMessage.utmCampaign ?? null,
            utmTerm: smsMessage.utmTerm ?? null,
          },
          created: {
            campaignId: createdCampaign.id,
            campaignName: createdCampaign.name,
            messageId: createdMessage.id,
            templateId: createdTemplate.id,
            templateName: templateNameToUse,
            dynamicSetId: createdDynamicSet.id,
          },
          notes,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // ── Email flow ──────────────────────────────────────────────────────────
      const emailMessage = firstMessage as EmailCampaignMessage;

      let templateContent = sourceTemplate.content as RcmlDocument;
      let rebrandApplied = false;
      let rebrandBrandStyleId: number | null = null;
      let rebrandBrandStyleName: string | null = null;
      let rebrandSource: 'explicit' | 'target-default' | 'none' = 'none';

      let resolvedBsId: number | null = args.targetBrandStyleId ?? null;
      if (resolvedBsId) {
        rebrandSource = 'explicit';
      } else {
        const targetBsList = await targetClient.brandStyles.list();
        const defaultBs = targetBsList.find((s) => s.isDefault);
        if (defaultBs) {
          resolvedBsId = defaultBs.id;
          rebrandSource = 'target-default';
        } else {
          notes.push(
            `No targetBrandStyleId provided and target account ${args.targetAlias} has no default brand style — template kept without rebrand. Style tab in the target editor will show "Custom" until a rebrand is run.`,
          );
        }
      }

      if (resolvedBsId) {
        const targetBs = await targetClient.brandStyles.get(resolvedBsId);
        if (!targetBs) {
          if (rebrandSource === 'explicit') {
            return {
              content: [{ type: 'text', text: `Target brand style ${resolvedBsId} not found in ${args.targetAlias}.` }],
              isError: true,
            };
          }
          notes.push(
            `Target default brand style ${resolvedBsId} could not be fetched — template kept without rebrand.`,
          );
        } else {
          const theme = emailThemeFromBrandStyle(targetBs);
          templateContent = applyTheme(templateContent, { ...theme, brandStyleId: targetBs.id });
          rebrandApplied = true;
          rebrandBrandStyleId = targetBs.id;
          rebrandBrandStyleName = targetBs.name;
        }
      }

      const createdCampaign = await targetClient.campaigns.createEmailCampaign({
        name: campaignName,
        ...(sendoutType ? { sendoutType } : {}),
      });
      if (!createdCampaign.id) {
        return {
          content: [{ type: 'text', text: 'Failed to create target campaign (no id returned).' }],
          isError: true,
        };
      }

      const createdMessage = await targetClient.messages.createEmailCampaignMessage(createdCampaign.id, {
        subject: emailMessage.subject ?? '',
        ...(hasValue(emailMessage.preheader) ? { preheader: emailMessage.preheader } : {}),
        ...(hasValue(emailMessage.fromName) ? { fromName: emailMessage.fromName } : {}),
        ...(hasValue(emailMessage.fromEmail) ? { fromEmail: emailMessage.fromEmail } : {}),
        ...(hasValue(emailMessage.utmCampaign) ? { utmCampaign: emailMessage.utmCampaign } : {}),
        ...(hasValue(emailMessage.utmTerm) ? { utmTerm: emailMessage.utmTerm } : {}),
      });
      if (!createdMessage.id) {
        return {
          content: [{ type: 'text', text: 'Failed to create target message (no id returned).' }],
          isError: true,
        };
      }

      const templateNameToUse = args.templateName
        ?? `${sourceTemplate.name} (copy ${formatTimestampSuffix(new Date())})`;
      const createdTemplate = await targetClient.templates.createEmailTemplate({
        name: templateNameToUse,
        content: templateContent,
      });
      if (!createdTemplate.id) {
        return {
          content: [{ type: 'text', text: 'Failed to create target template (no id returned).' }],
          isError: true,
        };
      }

      const createdDynamicSet = await targetClient.dynamicSets.create({
        messageId: createdMessage.id,
        templateId: createdTemplate.id,
        ...(firstDynamicSet.name ? { name: firstDynamicSet.name } : {}),
      });

      const result = {
        sourceAccount: args.sourceAlias,
        sourceCampaignId: args.sourceCampaignId,
        sourceCampaignName: sourceCampaign.name,
        sourceMessageType: 'email',
        targetAccount: args.targetAlias,
        rebrandApplied,
        rebrandSource,
        rebrandBrandStyleId,
        rebrandBrandStyleName,
        targetBrandStyleIdInput: args.targetBrandStyleId ?? null,
        sourceMessageSnapshot: {
          subject: emailMessage.subject ?? null,
          preheader: emailMessage.preheader ?? null,
          fromName: emailMessage.fromName ?? null,
          fromEmail: emailMessage.fromEmail ?? null,
          utmCampaign: emailMessage.utmCampaign ?? null,
          utmTerm: emailMessage.utmTerm ?? null,
        },
        created: {
          campaignId: createdCampaign.id,
          campaignName: createdCampaign.name,
          messageId: createdMessage.id,
          templateId: createdTemplate.id,
          templateName: templateNameToUse,
          dynamicSetId: createdDynamicSet.id,
        },
        notes,
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Cross-account campaign copy failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
