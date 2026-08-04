import type {
  BrandStyleColourEntry,
  BrandStyleFontEntry,
  BrandStyleImageEntry,
  BrandStyleLinkEntry,
  BrandStyleLinkType,
} from '@rule/sdk';
import {
  ensureExtension,
  fetchAssetAsDataUrl,
  mimeFromFilename,
  normaliseBase64ToDataUrl,
} from './asset-utils.js';
import type { Overrides } from './schemas.js';

interface AssetSource {
  name?: string;
  base64?: string;
  url?: string;
}

interface ResolvedAsset {
  dataUrl: string;
  mime: string;
}

async function resolveAsset(
  asset: AssetSource,
  fallbackMime: string,
  maxBytes: number,
  timeoutMs: number,
): Promise<ResolvedAsset> {
  if (asset.base64) return normaliseBase64ToDataUrl(asset.base64, fallbackMime);
  if (asset.url) return fetchAssetAsDataUrl(asset.url, fallbackMime, maxBytes, timeoutMs);
  throw new Error('Asset has neither base64 nor url.');
}

export interface ApplyOverridesResult {
  colours: BrandStyleColourEntry[];
  links: BrandStyleLinkEntry[];
  fonts: BrandStyleFontEntry[];
  images: BrandStyleImageEntry[];
  name?: string;
  description?: string | null;
  isDefault?: boolean;
  notes: string[];
}

export interface ApplyOverridesOptions {
  overrides?: Overrides;
  baseName: string;
  baseDescription?: string | null;
  baseColours: BrandStyleColourEntry[];
  baseLinks: BrandStyleLinkEntry[];
  baseFonts: BrandStyleFontEntry[];
  baseImages: BrandStyleImageEntry[];
  fetchTimeoutMs: number;
  fetchMaxBytes: number;
}

export async function applyOverrides(opts: ApplyOverridesOptions): Promise<ApplyOverridesResult> {
  const {
    overrides = {},
    baseName,
    baseDescription,
    baseColours,
    baseLinks,
    baseFonts,
    baseImages,
    fetchTimeoutMs,
    fetchMaxBytes,
  } = opts;

  const notes: string[] = [];

  const coloursByType = new Map(baseColours.map((c) => [c.type, c] as const));
  if (overrides.colours) {
    for (const c of overrides.colours) {
      coloursByType.set(c.type, c);
    }
  }
  if (overrides.removeColours) {
    for (const t of overrides.removeColours) coloursByType.delete(t);
  }

  const linksByType = new Map<BrandStyleLinkType, BrandStyleLinkEntry>(
    baseLinks.map((l) => [l.type, l] as const),
  );
  if (overrides.links) {
    for (const l of overrides.links) {
      linksByType.set(l.type as BrandStyleLinkType, {
        type: l.type as BrandStyleLinkType,
        link: l.link,
      });
    }
  }
  if (overrides.removeLinks) {
    for (const t of overrides.removeLinks) linksByType.delete(t as BrandStyleLinkType);
  }

  const fontsByRole = new Map(baseFonts.map((f) => [f.type, f] as const));
  if (overrides.fonts) {
    for (const f of overrides.fonts) {
      const entry: BrandStyleFontEntry = {
        type: f.type,
        name: f.name,
        origin: f.origin,
        ...(f.originId ? { originId: f.originId } : {}),
        ...(f.weights ? { weights: f.weights } : {}),
      };
      if (f.origin === 'custom') {
        if (!f.file) {
          notes.push(
            `Font override '${f.type}' has origin=custom but no file provided — skipping override.`,
          );
          continue;
        }
        try {
          const fallbackMime = mimeFromFilename(f.file.name, 'application/octet-stream');
          const asset = await resolveAsset(f.file, fallbackMime, fetchMaxBytes, fetchTimeoutMs);
          const rawName = f.file.name ?? f.name;
          const finalName = ensureExtension(rawName, asset.mime, 'bin');
          entry.font = { name: finalName, file: asset.dataUrl };
        } catch (err) {
          notes.push(
            `Failed to load override font '${f.type}': ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
          continue;
        }
      }
      fontsByRole.set(f.type, entry);
    }
  }
  if (overrides.removeFonts) {
    for (const t of overrides.removeFonts) fontsByRole.delete(t);
  }

  const imagesByType = new Map(baseImages.map((i) => [i.type, i] as const));
  if (overrides.images) {
    for (const img of overrides.images) {
      try {
        const fallbackMime = mimeFromFilename(img.file.name, 'image/png');
        const asset = await resolveAsset(img.file, fallbackMime, fetchMaxBytes, fetchTimeoutMs);
        const rawName = img.file.name ?? `${img.type}`;
        const finalName = ensureExtension(rawName, asset.mime, 'png');
        imagesByType.set(img.type, {
          type: img.type,
          image: { name: finalName, file: asset.dataUrl },
        });
      } catch (err) {
        notes.push(
          `Failed to load override image '${img.type}': ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
  }
  if (overrides.removeImages) {
    for (const t of overrides.removeImages) imagesByType.delete(t);
  }

  return {
    colours: Array.from(coloursByType.values()),
    links: Array.from(linksByType.values()),
    fonts: Array.from(fontsByRole.values()),
    images: Array.from(imagesByType.values()),
    name: overrides.name ?? baseName,
    description: 'description' in overrides ? overrides.description : baseDescription,
    isDefault: overrides.isDefault,
    notes,
  };
}
