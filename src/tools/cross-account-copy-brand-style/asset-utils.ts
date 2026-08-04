const MIME_TO_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'font/ttf': 'ttf',
  'font/otf': 'otf',
  'font/woff': 'woff',
  'font/woff2': 'woff2',
  'font/sfnt': 'ttf',
  'application/font-woff': 'woff',
  'application/font-woff2': 'woff2',
  'application/x-font-ttf': 'ttf',
  'application/x-font-otf': 'otf',
  'application/vnd.ms-opentype': 'otf',
  'application/octet-stream': 'bin',
};

const EXTENSION_TO_MIME: Record<string, string> = Object.entries(MIME_TO_EXTENSION).reduce(
  (acc, [mime, ext]) => {
    if (!(ext in acc)) acc[ext] = mime;
    return acc;
  },
  {} as Record<string, string>,
);

function extensionOf(name: string | undefined): string | null {
  if (!name) return null;
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return null;
  const ext = name.slice(idx + 1).toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(ext)) return null;
  return ext;
}

export function ensureExtension(name: string, mime: string, fallbackExt = 'bin'): string {
  if (extensionOf(name)) return name;
  const ext = MIME_TO_EXTENSION[mime.toLowerCase()] ?? fallbackExt;
  return `${name}.${ext}`;
}

export function mimeFromFilename(name: string | undefined, fallback: string): string {
  const ext = extensionOf(name);
  if (!ext) return fallback;
  return EXTENSION_TO_MIME[ext] ?? fallback;
}

export function parseDataUrlMime(dataUrl: string, fallback: string): string {
  const match = /^data:([^;,]+)[;,]/.exec(dataUrl);
  return match ? match[1] : fallback;
}

export interface FetchedAsset {
  dataUrl: string;
  mime: string;
}

export async function fetchAssetAsDataUrl(
  url: string,
  fallbackMime: string,
  maxBytes: number,
  timeoutMs: number,
): Promise<FetchedAsset> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const advertised = Number(res.headers.get('content-length') ?? 0);
    if (advertised > maxBytes) {
      throw new Error(`Advertised size ${advertised} bytes exceeds limit ${maxBytes}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(`Downloaded size ${buf.length} bytes exceeds limit ${maxBytes}`);
    }
    const mime = res.headers.get('content-type')?.split(';')[0]?.trim() || fallbackMime;
    return {
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      mime,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function normaliseBase64ToDataUrl(value: string, fallbackMime: string): FetchedAsset {
  if (value.startsWith('data:')) {
    return { dataUrl: value, mime: parseDataUrlMime(value, fallbackMime) };
  }
  return {
    dataUrl: `data:${fallbackMime};base64,${value}`,
    mime: fallbackMime,
  };
}
