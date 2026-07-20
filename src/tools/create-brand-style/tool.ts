import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RuleClient } from '@rule/sdk';
import { inputSchemaShape } from './schemas.js';

type ColourEntry = {
  type: 'accent' | 'dark' | 'light' | 'brand' | 'side';
  hex: string;
  brightness: number;
};

function perceivedBrightness(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return Math.round(luminance * 100);
}

export function registerTool(server: McpServer, ruleClient: RuleClient): RegisteredTool {
  return server.registerTool('create-brand-style', {
    title: 'Create Brand Style',
    description:
      'Creates a new brand style in Rule.io from explicit color values. Use this when the ' +
      'user wants email colors that do not exist in any current brand style — creating a ' +
      'dedicated brand style keeps the email theme and campaign brandStyleId in sync, which ' +
      'prevents the campaign editor from breaking on color mismatches.\n\n' +
      'Color slot mapping (BrandStyle → EmailTheme):\n' +
      '- accentColor → Primary (CTA button background)\n' +
      '- brandColor → Secondary (brand-highlighted sections)\n' +
      '- lightColor → Body (content area background)\n' +
      '- sideColor → Background (outer canvas)\n' +
      '- darkColor → text color\n\n' +
      'After creation, pass the returned `id` as `brandStyleId` to create-email-campaign, ' +
      'create-default-email-campaign, or create-email-template — no color overrides needed.\n\n' +
      'Note: this tool does NOT change the account default brand style. The new brand style ' +
      'is available for use in templates, but the previous account default remains unchanged. ' +
      'Duplicate detection is intentionally NOT performed — if the account already has a ' +
      'brand style with similar colors, a new one will still be created. Managing duplicates ' +
      'is the user\'s responsibility (via the Rule.io dashboard).',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    const colours: ColourEntry[] = [];

    if (args.accentColor) {
      colours.push({ type: 'accent', hex: args.accentColor, brightness: perceivedBrightness(args.accentColor) });
    }
    if (args.brandColor) {
      colours.push({ type: 'brand', hex: args.brandColor, brightness: perceivedBrightness(args.brandColor) });
    }
    if (args.lightColor) {
      colours.push({ type: 'light', hex: args.lightColor, brightness: perceivedBrightness(args.lightColor) });
    }
    if (args.sideColor) {
      colours.push({ type: 'side', hex: args.sideColor, brightness: perceivedBrightness(args.sideColor) });
    }
    if (args.darkColor) {
      colours.push({ type: 'dark', hex: args.darkColor, brightness: perceivedBrightness(args.darkColor) });
    }

    const links = args.websiteUrl
      ? [{ type: 'website' as const, link: args.websiteUrl }]
      : undefined;

    const payload = {
      name: args.name,
      ...(colours.length > 0 ? { colours } : {}),
      ...(links ? { links } : {}),
    };

    try {
      const brandStyle = await ruleClient.brandStyles.createManually(payload);
      return {
        content: [{ type: 'text', text: JSON.stringify(brandStyle, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Brand style creation failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
