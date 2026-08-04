import { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type {
  BrandStyleColourEntry,
  BrandStyleFontEntry,
  BrandStyleImageEntry,
  BrandStyleLinkEntry,
  BrandStyleLinkType,
  CreateBrandStylePayload,
} from '@rule/sdk';
import { McpConfig } from '../../config.js';
import { getRuleClient } from '../../rule-client.js';
import { applyOverrides } from './apply-overrides.js';
import { ensureExtension, fetchAssetAsDataUrl } from './asset-utils.js';
import { inputSchemaShape } from './schemas.js';

const ASSET_FETCH_TIMEOUT_MS = 30_000;
const ASSET_MAX_BYTES = 5 * 1024 * 1024;

export function registerTool(server: McpServer, config: McpConfig): RegisteredTool {
  return server.registerTool('cross-account-copy-brand-style', {
    title: 'Copy Brand Style (Cross-Account)',
    description:
      'Copies a brand style from one Rule.io account to another. Both accounts must be ' +
      'configured in .env (use `list-configured-accounts` to see available aliases).\n\n' +
      'Default behaviour (no overrides): colours, links, non-custom fonts (system + ' +
      'Google), and images (logo/icon) are copied verbatim from the source. Set ' +
      '`includeAssets: true` to also copy custom font files (downloaded from the source ' +
      'S3 URL and re-uploaded; per-asset: 30s timeout, 5 MB limit).\n\n' +
      'Optional `overrides` lets you tweak the copy: replace specific colour/link/font/' +
      'image slots by `type`, drop slots via `remove*` arrays, or change name/description/' +
      'isDefault. Overrides for custom fonts and images accept either `file.base64` (raw ' +
      'base64 or full data URL) or `file.url` (URL to fetch). Fields not mentioned in ' +
      'overrides keep their source values. Failed asset resolutions are reported in `notes`.',
    inputSchema: inputSchemaShape,
  }, async (args) => {
    try {
      const sourceClient = getRuleClient(config, args.sourceAlias);
      const targetClient = getRuleClient(config, args.targetAlias);

      const source = await sourceClient.brandStyles.get(args.sourceBrandStyleId);
      if (!source) {
        return {
          content: [{
            type: 'text',
            text: `Source brand style ${args.sourceBrandStyleId} not found in ${args.sourceAlias}.`,
          }],
          isError: true,
        };
      }

      const baseNotes: string[] = [];

      const baseColours: BrandStyleColourEntry[] = (source.colours ?? []).map((c) => ({
        type: c.type,
        hex: c.hex,
        brightness: c.brightness,
      }));

      const baseLinks: BrandStyleLinkEntry[] = (source.links ?? []).map((l) => ({
        type: l.type as BrandStyleLinkType,
        link: l.link,
      }));

      const sourceFonts = source.fonts ?? [];
      const baseFonts: BrandStyleFontEntry[] = [];

      for (const f of sourceFonts) {
        if (f.origin === 'system' || f.origin === 'google') {
          baseFonts.push({
            type: f.type,
            name: f.name,
            origin: f.origin,
            ...(f.originId !== null && f.originId !== undefined ? { originId: f.originId } : {}),
            ...(f.weights ? { weights: f.weights } : {}),
          });
          continue;
        }
        if (f.origin === 'custom') {
          if (!args.includeAssets) {
            baseNotes.push(
              `Skipped custom font '${f.originName ?? f.name}' (${f.type}) — set includeAssets: true to copy it.`
            );
            continue;
          }
          const fileWithUrl = (f as unknown as { file?: { full_url?: string; url?: string; name?: string } }).file;
          const fileUrl = fileWithUrl?.full_url ?? fileWithUrl?.url ?? f.url ?? null;
          const fileName = fileWithUrl?.name ?? f.name;
          const displayName = f.originName ?? f.name;
          if (!fileUrl) {
            baseNotes.push(`Failed to copy custom font '${displayName}' (${f.type}) — no source file URL available.`);
            continue;
          }
          try {
            const asset = await fetchAssetAsDataUrl(
              fileUrl,
              'application/octet-stream',
              ASSET_MAX_BYTES,
              ASSET_FETCH_TIMEOUT_MS,
            );
            const finalName = ensureExtension(fileName, asset.mime, 'bin');
            baseFonts.push({
              type: f.type,
              name: displayName,
              origin: 'custom',
              ...(f.originId !== null && f.originId !== undefined ? { originId: f.originId } : {}),
              ...(f.weights ? { weights: f.weights } : {}),
              font: { name: finalName, file: asset.dataUrl },
            });
          } catch (err) {
            baseNotes.push(
              `Failed to copy custom font '${displayName}' (${f.type}) from ${fileUrl}: ${
                err instanceof Error ? err.message : String(err)
              }`
            );
          }
        }
      }

      const baseImages: BrandStyleImageEntry[] = [];
      const sourceImages = source.images ?? [];
      for (const img of sourceImages) {
        if (!img.type) continue;
        const imgUrl = img.publicPath;
        if (!imgUrl) {
          baseNotes.push(`Failed to copy image '${img.type}' — no source URL available.`);
          continue;
        }
        try {
          const asset = await fetchAssetAsDataUrl(
            imgUrl,
            'image/png',
            ASSET_MAX_BYTES,
            ASSET_FETCH_TIMEOUT_MS,
          );
          const rawName = imgUrl.split('/').pop() ?? `${img.type}`;
          const finalName = ensureExtension(rawName, asset.mime, 'png');
          baseImages.push({
            type: img.type,
            image: { name: finalName, file: asset.dataUrl },
          });
        } catch (err) {
          baseNotes.push(
            `Failed to copy image '${img.type}' from ${imgUrl}: ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }

      const baseName = args.overrides?.name ?? args.newName ?? source.name;
      const baseDescription = source.description ?? null;

      const merged = await applyOverrides({
        overrides: args.overrides,
        baseName,
        baseDescription,
        baseColours,
        baseLinks,
        baseFonts,
        baseImages,
        fetchTimeoutMs: ASSET_FETCH_TIMEOUT_MS,
        fetchMaxBytes: ASSET_MAX_BYTES,
      });

      const payload: CreateBrandStylePayload = {
        name: merged.name ?? baseName,
        ...(merged.description !== null && merged.description !== undefined
          ? { description: merged.description }
          : {}),
        ...(merged.isDefault !== undefined ? { isDefault: merged.isDefault } : {}),
        ...(merged.colours.length > 0 ? { colours: merged.colours } : {}),
        ...(merged.links.length > 0 ? { links: merged.links } : {}),
        ...(merged.fonts.length > 0 ? { fonts: merged.fonts } : {}),
        ...(merged.images.length > 0 ? { images: merged.images } : {}),
      };

      const created = await targetClient.brandStyles.createManually(payload);

      const notes = [...baseNotes, ...merged.notes];

      const result = {
        sourceAccount: args.sourceAlias,
        sourceBrandStyleId: args.sourceBrandStyleId,
        sourceBrandStyleName: source.name,
        targetAccount: args.targetAlias,
        includeAssets: args.includeAssets ?? false,
        overridesApplied: Boolean(args.overrides),
        assetsCopied: {
          customFonts: merged.fonts.filter((f) => f.origin === 'custom').length,
          images: merged.images.length,
        },
        createdBrandStyle: created,
        notes,
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text',
          text: `Cross-account brand style copy failed: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  });
}
