// Cache decoded HTMLImageElements so previews stay instantaneous
const imgCache = new Map<string, Promise<HTMLImageElement>>();

export interface PreparedImageEntry {
  baseLuma: Uint8Array;
  histogram: number[];
  width: number;
  height: number;
  sourceUrl: string;
}

// Bounded LRU cache of cropped/masked/rotated/resampled grayscale buffers
// keyed by geometry + source + mask, so curve/filter/dither/threshold edits stay instantaneous.
const MAX_PREP_CACHE_ENTRIES = 24;
const imagePrepCache = new Map<string, PreparedImageEntry>();

export function hashStringFast(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

export function getPrepCache(key: string): PreparedImageEntry | undefined {
  const entry = imagePrepCache.get(key);
  if (!entry) return undefined;
  // Refresh LRU order
  imagePrepCache.delete(key);
  imagePrepCache.set(key, entry);
  return entry;
}

export function setPrepCache(key: string, entry: PreparedImageEntry): void {
  // Skip caching extremely huge tile canvases (> 4.5M pixels)
  if (entry.width * entry.height > 4_500_000) return;
  if (imagePrepCache.has(key)) {
    imagePrepCache.delete(key);
  } else if (imagePrepCache.size >= MAX_PREP_CACHE_ENTRIES) {
    const oldest = imagePrepCache.keys().next().value;
    if (oldest !== undefined) imagePrepCache.delete(oldest);
  }
  imagePrepCache.set(key, entry);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = imgCache.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imgCache.delete(src);
      reject(err);
    };
    img.src = src;
  });
  imgCache.set(src, p);
  return p;
}

export function clearImageCacheFor(src: string): void {
  imgCache.delete(src);
  for (const [key, entry] of imagePrepCache.entries()) {
    if (entry.sourceUrl === src) {
      imagePrepCache.delete(key);
    }
  }
}
