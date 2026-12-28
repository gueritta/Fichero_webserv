import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {
  BarcodeElement,
  CounterElement,
  DitherMode,
  DOTS_PER_MM,
  ImageDivideConfig,
  ImageElement,
  LabelScene,
  MarkdownElement,
  MAX_WIDTH_DOTS,
  MAX_WIDTH_MM,
  RenderedTile,
  RenderResult,
  ShapeElement,
  SvgElement,
  TextElement,
  VerticalAlign,
} from '../types/studio';
import { buildCurveLut } from './curveMath';
import {
  computeDecoMetrics,
  renderElementDecorations,
  renderMarkdownElementToCanvas,
  type ObstacleRectPx,
} from './markdownCanvas';
import { applySvgRenderOverrides } from '../utils/svgSanitizer';

// Cache decoded HTMLImageElements so previews stay instantaneous
const imgCache = new Map<string, Promise<HTMLImageElement>>();

interface PreparedImageEntry {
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

function hashStringFast(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

function getPrepCache(key: string): PreparedImageEntry | undefined {
  const entry = imagePrepCache.get(key);
  if (!entry) return undefined;
  // Refresh LRU order
  imagePrepCache.delete(key);
  imagePrepCache.set(key, entry);
  return entry;
}

function setPrepCache(key: string, entry: PreparedImageEntry): void {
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

/**
 * High-quality multi-step progressive downsampler.
 * Stepping down by <= 2x per pass avoids aliasing/shimmer on photos and fine line art.
 */
function drawImageHighQuality(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scaleX = sw / Math.max(1, dw);
  const scaleY = sh / Math.max(1, dh);
  if (scaleX <= 2.2 && scaleY <= 2.2) {
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  let curW = Math.max(1, Math.round(sw));
  let curH = Math.max(1, Math.round(sh));
  let tmp = document.createElement('canvas');
  let nextW = Math.max(Math.round(dw), Math.ceil(curW / 2));
  let nextH = Math.max(Math.round(dh), Math.ceil(curH / 2));
  tmp.width = nextW;
  tmp.height = nextH;
  const t0 = tmp.getContext('2d')!;
  t0.fillStyle = '#ffffff';
  t0.fillRect(0, 0, nextW, nextH);
  t0.imageSmoothingEnabled = true;
  t0.imageSmoothingQuality = 'high';
  t0.drawImage(source, sx, sy, sw, sh, 0, 0, nextW, nextH);
  curW = nextW;
  curH = nextH;

  while (curW > dw * 2.2 || curH > dh * 2.2) {
    nextW = Math.max(Math.round(dw), Math.ceil(curW / 2));
    nextH = Math.max(Math.round(dh), Math.ceil(curH / 2));
    if (nextW === curW && nextH === curH) break;
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sc = step.getContext('2d')!;
    sc.fillStyle = '#ffffff';
    sc.fillRect(0, 0, nextW, nextH);
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(tmp, 0, 0, curW, curH, 0, 0, nextW, nextH);
    tmp = step;
    curW = nextW;
    curH = nextH;
  }

  ctx.drawImage(tmp, 0, 0, curW, curH, dx, dy, dw, dh);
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

export function resolveCounterText(
  el: CounterElement,
  copyIndex: number,
  serialNumber?: string | null
): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const nVal = el.start + copyIndex * el.step;
  const nStr = String(Math.max(0, nVal)).padStart(Math.max(1, el.padWidth || 1), '0');
  const sn = serialNumber && serialNumber.trim() ? serialNumber.trim() : 'FC6181-LOCAL';

  const core = (el.template || '{n}')
    .replaceAll('{n}', nStr)
    .replaceAll('{serial}', sn)
    .replaceAll('{date}', `${yyyy}-${mm}-${dd}`)
    .replaceAll('{time}', `${hh}:${mi}:${ss}`);

  return `${el.prefix || ''}${core}${el.suffix || ''}`;
}

/**
 * FR-1 density render-match:
 * Density 1 = lightest burn (higher luminance required to turn black -> fewer dots)
 * Density 6 = neutral default (threshold 128)
 * Density 10 = heaviest burn (lower threshold -> darker/fatter blacks)
 */
function densityToThreshold(density: number, bias = 0): number {
  const d = Math.max(1, Math.min(10, density || 6));
  const base = 128 + (d - 6) * 14;
  return Math.max(16, Math.min(240, base + bias));
}

function densityToFloydGain(density: number, bias = 0): number {
  const d = Math.max(1, Math.min(10, density || 6));
  return (d - 6) * 11 + bias * 0.7;
}

function applySharpen(luma: Float32Array<ArrayBuffer>, w: number, h: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(luma.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        out[idx] = luma[idx];
        continue;
      }
      const val =
        5 * luma[idx] -
        luma[idx - 1] -
        luma[idx + 1] -
        luma[idx - w] -
        luma[idx + w];
      out[idx] = Math.max(0, Math.min(255, val));
    }
  }
  return out;
}

function ditherImageData(
  imgData: ImageData,
  mode: DitherMode,
  density: number,
  thresholdBias = 0,
  skipWhiteAlpha = false,
  explicitThreshold?: number
): void {
  const { data, width: w, height: h } = imgData;
  const n = w * h;
  const luma = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const a = data[p + 3] / 255;
    if (skipWhiteAlpha && a < 0.05) {
      luma[i] = 255;
    } else {
      const r = data[p] * a + 255 * (1 - a);
      const g = data[p + 1] * a + 255 * (1 - a);
      const b = data[p + 2] * a + 255 * (1 - a);
      luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  if (mode === 'threshold') {
    const th = explicitThreshold ?? densityToThreshold(density, thresholdBias);
    for (let i = 0; i < n; i++) {
      const v = luma[i] < th ? 0 : 255;
      const p = i * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    }
    return;
  }

  const gain = densityToFloydGain(density, thresholdBias);
  for (let i = 0; i < n; i++) {
    luma[i] = Math.max(0, Math.min(255, luma[i] - gain));
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const oldP = luma[i];
      const newP = oldP < 128 ? 0 : 255;
      luma[i] = newP;
      const err = oldP - newP;
      if (x + 1 < w) luma[i + 1] += (err * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) luma[i + w - 1] += (err * 3) / 16;
        luma[i + w] += (err * 5) / 16;
        if (x + 1 < w) luma[i + w + 1] += (err * 1) / 16;
      }
      const p = i * 4;
      data[p] = newP;
      data[p + 1] = newP;
      data[p + 2] = newP;
      data[p + 3] = 255;
    }
  }
}

function buildInkLayerFromImageData(srcData: ImageData): HTMLCanvasElement {
  const { width, height, data: s } = srcData;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;
  const dstData = ctx.createImageData(width, height);
  const d = dstData.data;
  for (let i = 0; i < s.length; i += 4) {
    if (s[i] < 128) {
      d[i] = 17;
      d[i + 1] = 17;
      d[i + 2] = 17;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(dstData, 0, 0);
  return out;
}

function buildInkLayerFromMono(monoCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const srcCtx = monoCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, monoCanvas.width, monoCanvas.height);
  return buildInkLayerFromImageData(srcData);
}

function applyInvertToCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Draw a non-destructive placeholder box on canvas when a server asset is missing.
 */
function drawMissingAssetPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  effScale: number
) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1.5, effScale * 0.25);
  ctx.setLineDash([Math.max(4, effScale * 0.8), Math.max(3, effScale * 0.6)]);
  ctx.strokeRect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2));
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(x + w - 2, y + h - 2);
  ctx.moveTo(x + w - 2, y + 2);
  ctx.lineTo(x + 2, y + h - 2);
  ctx.lineWidth = Math.max(1, effScale * 0.12);
  ctx.stroke();

  const fontSize = Math.max(8, Math.min(18, Math.min(w, h) * 0.18));
  ctx.fillStyle = '#ffffff';
  const tw = Math.min(w - 6, label.length * fontSize * 0.62 + 8);
  ctx.fillRect(x + (w - tw) / 2, y + h / 2 - fontSize * 0.7, tw, fontSize * 1.4);
  ctx.fillStyle = '#000000';
  ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2, Math.max(8, w - 8));
  ctx.restore();
}

export async function processImageElementToCanvas(
  el: ImageElement,
  targetW: number,
  targetH: number,
  labelDither: DitherMode,
  density: number
): Promise<{ canvas: HTMLCanvasElement; histogram: number[] }> {
  const sourceUrl = el.src || (el.asset?.path ? `/api/${el.asset.path}` : '');
  if (!sourceUrl) throw new Error('Missing image source');

  const tw = Math.max(1, Math.round(targetW));
  const th = Math.max(1, Math.round(targetH));
  const normAngle = (((el.angle || 0) % 360) + 360) % 360;
  const fitMode = el.image.fit || 'contain';
  const cropKey = el.crop ? `${Math.round(el.crop.x)},${Math.round(el.crop.y)},${Math.round(el.crop.w)},${Math.round(el.crop.h)}` : 'full';
  const maskKey = el.mask ? hashStringFast(el.mask) : 'nomask';
  const prepKey = `${sourceUrl}|${cropKey}|${maskKey}|${normAngle.toFixed(2)}|${fitMode}|${tw}x${th}`;

  let prepared = getPrepCache(prepKey);
  if (!prepared) {
    const img = await loadImage(sourceUrl);
    const natW = img.naturalWidth || el.naturalW || 1;
    const natH = img.naturalHeight || el.naturalH || 1;
    const cx = el.crop ? Math.max(0, Math.min(natW - 1, Math.round(el.crop.x))) : 0;
    const cy = el.crop ? Math.max(0, Math.min(natH - 1, Math.round(el.crop.y))) : 0;
    const cw = el.crop ? Math.max(1, Math.min(natW - cx, Math.round(el.crop.w))) : natW;
    const ch = el.crop ? Math.max(1, Math.min(natH - cy, Math.round(el.crop.h))) : natH;

    // Cap working resolution to 2x target edge so huge 12MP photos don't stall masking/rotation/histogram
    const maxWorkEdge = Math.max(tw, th, 256) * 2;
    const workScale = Math.min(1, maxWorkEdge / Math.max(cw, ch));
    const ww = Math.max(1, Math.round(cw * workScale));
    const wh = Math.max(1, Math.round(ch * workScale));

    const work = document.createElement('canvas');
    work.width = ww;
    work.height = wh;
    const wCtx = work.getContext('2d')!;
    wCtx.fillStyle = '#ffffff';
    wCtx.fillRect(0, 0, ww, wh);
    drawImageHighQuality(wCtx, img, cx, cy, cw, ch, 0, 0, ww, wh);

    if (el.mask) {
      try {
        const maskImg = await loadImage(el.mask);
        const maskNatW = maskImg.naturalWidth || natW;
        const maskNatH = maskImg.naturalHeight || natH;
        const mSx = (cx / natW) * maskNatW;
        const mSy = (cy / natH) * maskNatH;
        const mSw = (cw / natW) * maskNatW;
        const mSh = (ch / natH) * maskNatH;
        const mCanvas = document.createElement('canvas');
        mCanvas.width = ww;
        mCanvas.height = wh;
        const mCtx = mCanvas.getContext('2d')!;
        mCtx.imageSmoothingEnabled = true;
        mCtx.drawImage(maskImg, mSx, mSy, mSw, mSh, 0, 0, ww, wh);
        const mData = mCtx.getImageData(0, 0, ww, wh).data;
        const wImg = wCtx.getImageData(0, 0, ww, wh);
        const wd = wImg.data;
        for (let i = 0; i < mData.length; i += 4) {
          const ma = mData[i + 3];
          if (ma > 20) {
            const strength = ma / 255;
            const inv = 1 - strength;
            const white = 255 * strength;
            wd[i] = Math.round(wd[i] * inv + white);
            wd[i + 1] = Math.round(wd[i + 1] * inv + white);
            wd[i + 2] = Math.round(wd[i + 2] * inv + white);
          }
        }
        wCtx.putImageData(wImg, 0, 0);
      } catch {
        // ignore invalid mask
      }
    }

    // Fast strided histogram (max ~65k samples — visually identical, vastly faster)
    const rawImgData = wCtx.getImageData(0, 0, ww, wh);
    const histogram = new Array<number>(256).fill(0);
    const rd = rawImgData.data;
    const totalPixels = ww * wh;
    const stride = Math.max(1, Math.floor(totalPixels / 65536)) * 4;
    for (let i = 0; i < rd.length; i += stride) {
      const l = (rd[i] * 77 + rd[i + 1] * 150 + rd[i + 2] * 29) >> 8;
      histogram[l]++;
    }

    let rotCanvas = work;
    if (normAngle !== 0) {
      const rad = (normAngle * Math.PI) / 180;
      const isRight = Math.abs(normAngle - 90) < 0.01 || Math.abs(normAngle - 270) < 0.01;
      const isHalf = Math.abs(normAngle - 180) < 0.01;
      let rw = ww;
      let rh = wh;
      if (isRight) {
        rw = wh;
        rh = ww;
      } else if (!isHalf) {
        rw = Math.ceil(Math.abs(ww * Math.cos(rad)) + Math.abs(wh * Math.sin(rad)));
        rh = Math.ceil(Math.abs(ww * Math.sin(rad)) + Math.abs(wh * Math.cos(rad)));
      }
      rotCanvas = document.createElement('canvas');
      rotCanvas.width = rw;
      rotCanvas.height = rh;
      const rCtx = rotCanvas.getContext('2d')!;
      rCtx.fillStyle = '#ffffff';
      rCtx.fillRect(0, 0, rw, rh);
      rCtx.imageSmoothingEnabled = !isRight && !isHalf;
      rCtx.imageSmoothingQuality = 'high';
      rCtx.translate(rw / 2, rh / 2);
      rCtx.rotate(rad);
      rCtx.drawImage(work, -ww / 2, -wh / 2);
    }

    const fitted = document.createElement('canvas');
    fitted.width = tw;
    fitted.height = th;
    const fCtx = fitted.getContext('2d')!;
    fCtx.fillStyle = '#ffffff';
    fCtx.fillRect(0, 0, tw, th);

    const srcRatio = rotCanvas.width / rotCanvas.height;
    const dstRatio = tw / th;
    let dx = 0, dy = 0, dw = tw, dh = th;
    if (fitMode === 'contain') {
      if (srcRatio > dstRatio) {
        dw = tw;
        dh = Math.round(tw / srcRatio);
        dy = Math.round((th - dh) / 2);
      } else {
        dh = th;
        dw = Math.round(th * srcRatio);
        dx = Math.round((tw - dw) / 2);
      }
    } else if (fitMode === 'cover') {
      if (srcRatio > dstRatio) {
        dh = th;
        dw = Math.round(th * srcRatio);
        dx = Math.round((tw - dw) / 2);
      } else {
        dw = tw;
        dh = Math.round(tw / srcRatio);
        dy = Math.round((th - dh) / 2);
      }
    }
    drawImageHighQuality(fCtx, rotCanvas, 0, 0, rotCanvas.width, rotCanvas.height, dx, dy, dw, dh);

    const fImg = fCtx.getImageData(0, 0, tw, th);
    const fd = fImg.data;
    const n = tw * th;
    const baseLuma = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      baseLuma[i] = (fd[p] * 77 + fd[p + 1] * 150 + fd[p + 2] * 29) >> 8;
    }

    prepared = { baseLuma, histogram, width: tw, height: th, sourceUrl };
    setPrepCache(prepKey, prepared);
  }

  // Single-pass tone curve -> filter -> sharpen -> optional overlay -> dither -> invert
  const n = tw * th;
  const lut = buildCurveLut(el.image.curve);
  const preset = el.image.filter || 'none';
  const baseLuma = prepared.baseLuma;
  let luma: Float32Array<ArrayBuffer> = new Float32Array(n);

  if (preset === 'bw') {
    for (let i = 0; i < n; i++) luma[i] = lut[baseLuma[i]] < 128 ? 0 : 255;
  } else if (preset === 'posterize') {
    for (let i = 0; i < n; i++) luma[i] = Math.round((lut[baseLuma[i]] / 255) * 3) * 85;
  } else {
    for (let i = 0; i < n; i++) luma[i] = lut[baseLuma[i]];
  }

  if (preset === 'sharpen') {
    luma = applySharpen(luma, tw, th);
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = tw;
  outCanvas.height = th;
  const outCtx = outCanvas.getContext('2d')!;

  if (el.image.textOverlay?.enabled && el.image.textOverlay.text.trim()) {
    const ov = el.image.textOverlay;
    const ovCanvas = document.createElement('canvas');
    ovCanvas.width = tw;
    ovCanvas.height = th;
    const oCtx = ovCanvas.getContext('2d')!;
    const fontPx = Math.max(10, Math.round(ov.sizeMm * (tw / Math.max(1, el.w))));
    oCtx.font = `700 ${fontPx}px "Plus Jakarta Sans", Helvetica, sans-serif`;
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    const ty = Math.round((Math.max(0, Math.min(100, ov.yPct)) / 100) * th);
    if (ov.bgBox) {
      const m = oCtx.measureText(ov.text);
      const padX = Math.round(fontPx * 0.45);
      const padY = Math.round(fontPx * 0.25);
      oCtx.fillStyle = ov.color === 'white' ? '#000000' : '#ffffff';
      oCtx.fillRect(tw / 2 - m.width / 2 - padX, ty - fontPx / 2 - padY, m.width + padX * 2, fontPx + padY * 2);
    }
    oCtx.fillStyle = ov.color === 'white' ? '#ffffff' : '#000000';
    oCtx.fillText(ov.text, tw / 2, ty);
    const od = oCtx.getImageData(0, 0, tw, th).data;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const a = od[p + 3];
      if (a > 0) {
        const ovL = (od[p] * 77 + od[p + 1] * 150 + od[p + 2] * 29) >> 8;
        const alpha = a / 255;
        luma[i] = luma[i] * (1 - alpha) + ovL * alpha;
      }
    }
  }

  const effectiveDither: DitherMode =
    el.image.dither && el.image.dither !== 'inherit' ? el.image.dither : labelDither;
  const bias = el.image.thresholdBias || 0;
  const outImg = outCtx.createImageData(tw, th);
  const out = outImg.data;
  const invert = Boolean(el.invert);

  if (effectiveDither === 'threshold') {
    const thVal = densityToThreshold(density, bias);
    const dark = invert ? 255 : 0;
    const light = invert ? 0 : 255;
    for (let i = 0; i < n; i++) {
      const v = luma[i] < thVal ? dark : light;
      const p = i * 4;
      out[p] = v;
      out[p + 1] = v;
      out[p + 2] = v;
      out[p + 3] = 255;
    }
  } else {
    const gain = densityToFloydGain(density, bias);
    const dark = invert ? 255 : 0;
    const light = invert ? 0 : 255;
    if (gain !== 0) {
      for (let i = 0; i < n; i++) {
        const s = luma[i] - gain;
        luma[i] = s < 0 ? 0 : s > 255 ? 255 : s;
      }
    }
    for (let y = 0; y < th; y++) {
      const row = y * tw;
      const hasNextRow = y + 1 < th;
      for (let x = 0; x < tw; x++) {
        const i = row + x;
        const oldP = luma[i];
        const newP = oldP < 128 ? 0 : 255;
        const err = oldP - newP;
        if (x + 1 < tw) luma[i + 1] += err * 0.4375; // 7/16
        if (hasNextRow) {
          const next = i + tw;
          if (x > 0) luma[next - 1] += err * 0.1875; // 3/16
          luma[next] += err * 0.3125; // 5/16
          if (x + 1 < tw) luma[next + 1] += err * 0.0625; // 1/16
        }
        const v = newP === 0 ? dark : light;
        const p = i * 4;
        out[p] = v;
        out[p + 1] = v;
        out[p + 2] = v;
        out[p + 3] = 255;
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return { canvas: outCanvas, histogram: prepared.histogram };
}

/**
 * Rasterizes a sanitized SvgElement directly at exact target dot dimensions (never upscaled).
 */
export async function renderSvgElementToCanvas(
  el: SvgElement,
  targetW: number,
  targetH: number,
  labelDither: DitherMode,
  density: number
): Promise<HTMLCanvasElement> {
  const tw = Math.max(8, Math.round(targetW));
  const th = Math.max(8, Math.round(targetH));
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = el.invert ? '#000000' : '#ffffff';
  ctx.fillRect(0, 0, tw, th);

  // If rasterize-to-image lock is enabled with a snapshot, draw locked bitmap
  if (el.rasterizeLock && el.rasterDataUrl) {
    const lockedImg = await loadImage(el.rasterDataUrl);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lockedImg, 0, 0, tw, th);
    return canvas;
  }

  const overridden = applySvgRenderOverrides(el.markup, {
    targetWmm: el.w,
    targetHmm: el.h || 20,
    viewBox: el.viewBox,
    preserveAspectRatio: el.preserveAspectRatio !== false,
    strokeWidthMm: el.strokeWidthMm,
    colorMode: el.colorMode || 'auto',
    invert: el.invert,
  });

  const blob = new Blob([overridden], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = (e) => reject(e);
      im.src = blobUrl;
    });
    ctx.drawImage(img, 0, 0, tw, th);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }

  const effDither: DitherMode = el.dither && el.dither !== 'inherit' ? el.dither : labelDither;
  const imgData = ctx.getImageData(0, 0, tw, th);
  ditherImageData(imgData, effDither, density, 0, false, effDither === 'threshold' ? el.threshold : undefined);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function measureWithTracking(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) return ctx.measureText(text).width;
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * trackingPx;
}

function fillTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  y: number,
  align: 'left' | 'center' | 'right',
  trackingPx: number
) {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) {
    ctx.textAlign = align;
    ctx.fillText(text, anchorX, y);
    return;
  }
  const totalW = measureWithTracking(ctx, text, trackingPx);
  let cursor = align === 'center' ? anchorX - totalW / 2 : align === 'right' ? anchorX - totalW : anchorX;
  ctx.textAlign = 'left';
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + trackingPx;
  }
}

function roundRectCanvas(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

interface TextDrawOpts {
  fontSizePx: number;
  fontFamily: string;
  weight: number;
  italic?: boolean;
  align: 'left' | 'center' | 'right';
  vAlign: VerticalAlign;
  lineHeight: number;
  trackingPx: number;
  wrap: boolean;
  shrinkToFit: boolean;
  paddingPx: number;
  border?: boolean;
  borderWidthPx: number;
  borderRadiusPx: number;
  invert?: boolean;
  skipBg?: boolean;
  boxHPx?: number;
}

function drawStyledText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  opts: TextDrawOpts
): { overflow: boolean; warnings: string[] } {
  const warnings: string[] = [];
  let effSize = Math.max(5, opts.fontSizePx);
  const innerW = Math.max(6, maxW - opts.paddingPx * 2);

  const buildLines = (sz: number, trk: number) => {
    ctx.font = `${opts.italic ? 'italic ' : ''}${opts.weight} ${sz}px "${opts.fontFamily}", Helvetica, sans-serif`;
    const paragraphs = (text || '').split('\n');
    if (!opts.wrap) return paragraphs;
    const out: string[] = [];
    for (const para of paragraphs) {
      const words = para.split(' ');
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (measureWithTracking(ctx, test, trk) > innerW && line) {
          out.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      out.push(line);
    }
    return out;
  };

  let lines = buildLines(effSize, opts.trackingPx);
  const maxLineWidth = () =>
    lines.reduce((m, ln) => Math.max(m, measureWithTracking(ctx, ln, opts.trackingPx)), 0);

  if (opts.shrinkToFit) {
    let guard = 0;
    while (guard < 24 && effSize > 5) {
      const totalH = lines.length * effSize * opts.lineHeight + opts.paddingPx * 2;
      const tooWide = maxLineWidth() > innerW + 0.5;
      const tooTall = opts.boxHPx ? totalH > opts.boxHPx + 0.5 : false;
      if (!tooWide && !tooTall) break;
      effSize = Math.max(5, effSize * 0.92);
      lines = buildLines(effSize, opts.trackingPx * 0.92);
      guard++;
    }
  }

  ctx.font = `${opts.italic ? 'italic ' : ''}${opts.weight} ${effSize}px "${opts.fontFamily}", Helvetica, sans-serif`;
  ctx.textBaseline = 'top';

  const lineH = effSize * Math.max(0.95, opts.lineHeight);
  const contentH = Math.max(lineH, lines.length * lineH);
  const boxH = opts.boxHPx ? Math.max(opts.boxHPx, 1) : contentH + opts.paddingPx * 2;

  const overflow =
    maxLineWidth() > innerW + 1 || (opts.boxHPx ? contentH + opts.paddingPx * 2 > opts.boxHPx + 1 : false);
  if (overflow) warnings.push('Text overflows box bounds — enable wrap or shrink-to-fit.');

  if (opts.invert && !opts.skipBg) {
    ctx.fillStyle = '#000000';
    roundRectCanvas(ctx, 0, 0, maxW, boxH, opts.borderRadiusPx);
    ctx.fill();
  }
  if (opts.border) {
    ctx.strokeStyle = opts.invert ? '#ffffff' : '#000000';
    ctx.lineWidth = Math.max(1, opts.borderWidthPx);
    const half = ctx.lineWidth / 2;
    roundRectCanvas(ctx, half, half, Math.max(1, maxW - ctx.lineWidth), Math.max(1, boxH - ctx.lineWidth), opts.borderRadiusPx);
    ctx.stroke();
  }

  ctx.fillStyle = opts.invert ? '#ffffff' : '#000000';
  const anchorX =
    opts.align === 'center'
      ? maxW / 2
      : opts.align === 'right'
      ? maxW - opts.paddingPx
      : opts.paddingPx;

  let startY = opts.paddingPx;
  if (opts.boxHPx) {
    if (opts.vAlign === 'middle') startY = (opts.boxHPx - contentH) / 2;
    else if (opts.vAlign === 'bottom') startY = opts.boxHPx - opts.paddingPx - contentH;
  }

  lines.forEach((ln, idx) => {
    fillTextWithTracking(ctx, ln, anchorX, startY + idx * lineH, opts.align, opts.trackingPx);
  });

  return { overflow, warnings };
}

async function renderBarcodeCanvas(el: BarcodeElement, wPx: number, hPx: number): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = Math.max(10, Math.round(wPx));
  c.height = Math.max(10, Math.round(hPx));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  const data = (el.data || '').trim() || '6181';

  if (el.format === 'qr') {
    const size = Math.max(16, Math.min(c.width, c.height));
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, data, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
    const ox = Math.round((c.width - size) / 2);
    const oy = Math.round((c.height - size) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, ox, oy, size, size);
    if (el.invert) applyInvertToCanvas(c);
    return c;
  }

  const tmp = document.createElement('canvas');
  const formatMap: Record<string, string> = {
    code128: 'CODE128',
    code39: 'CODE39',
    ean13: 'EAN13',
    ean8: 'EAN8',
    upca: 'UPC',
    itf: 'ITF',
  };
  try {
    JsBarcode(tmp, data, {
      format: formatMap[el.format] || 'CODE128',
      displayValue: el.showText !== false,
      background: '#ffffff',
      lineColor: '#000000',
      margin: 6,
      width: Math.max(2, Math.round(c.width / 100)),
      height: Math.max(20, Math.round(c.height * (el.showText !== false ? 0.72 : 0.9))),
      fontSize: Math.max(14, Math.round(c.height * 0.16)),
      font: 'IBM Plex Mono',
    });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, c.width, c.height);
  } catch {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(c.width * 0.01));
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    ctx.fillStyle = '#000000';
    ctx.font = `600 ${Math.max(12, Math.round(c.height * 0.14))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Invalid ${el.format.toUpperCase()}`, c.width / 2, c.height / 2);
  }
  if (el.invert) applyInvertToCanvas(c);
  return c;
}

function drawShape(ctx: CanvasRenderingContext2D, el: ShapeElement, scale: number) {
  const w = Math.max(1, el.w * scale);
  const h = Math.max(1, (el.h ?? 0.5) * scale);
  const sw = Math.max(1, (el.stroke || 0.35) * scale);
  const fg = el.invert ? '#ffffff' : '#000000';
  if (el.invert) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.strokeStyle = fg;
  ctx.fillStyle = fg;
  ctx.lineWidth = sw;
  const dashMode = el.dash ?? (el.dashed ? 'dashed' : 'solid');
  if (dashMode === 'none') {
    if (el.kind === 'line' || !el.fill) return;
    ctx.setLineDash([]);
  } else if (dashMode === 'dashed') {
    ctx.setLineDash([Math.max(4, sw * 4), Math.max(3, sw * 3)]);
  } else if (dashMode === 'dotted') {
    ctx.setLineDash([Math.max(1, sw), Math.max(2, sw * 2)]);
  } else if (dashMode === 'dashdot') {
    ctx.setLineDash([Math.max(4, sw * 4), Math.max(2, sw * 2), Math.max(1, sw), Math.max(2, sw * 2)]);
  } else {
    ctx.setLineDash([]);
  }

  if (el.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  } else if (el.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - sw / 2), Math.max(1, h / 2 - sw / 2), 0, 0, Math.PI * 2);
    if (el.fill) ctx.fill();
    else ctx.stroke();
  } else {
    const r = (el.radius || 0) * scale;
    if (el.fill) {
      roundRectCanvas(ctx, 0, 0, w, h, r);
      ctx.fill();
    } else {
      roundRectCanvas(ctx, sw / 2, sw / 2, Math.max(1, w - sw), Math.max(1, h - sw), r);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

export function computeDivideLayout(el: ImageElement, div: ImageDivideConfig) {
  const cols =
    div.mode === 'grid'
      ? Math.max(1, Math.min(8, Math.round(div.cols || 2)))
      : Math.max(1, Math.ceil(el.w / Math.max(10, Math.min(MAX_WIDTH_MM, div.tileWmm || 50))));
  const rows =
    div.mode === 'grid'
      ? Math.max(1, Math.min(8, Math.round(div.rows || 2)))
      : Math.max(1, Math.ceil((el.h || 40) / Math.max(10, Math.min(200, div.tileHmm || 40))));

  const overlapMm = Math.max(0, Math.min(10, div.overlapMm || 0));
  const tileWmm = Math.min(MAX_WIDTH_MM, Math.max(10, div.tileWmm || MAX_WIDTH_MM));
  const tileHmm = Math.min(200, Math.max(10, div.tileHmm || 40));
  const totalWmm = cols * tileWmm - (cols - 1) * overlapMm;
  const totalHmm = rows * tileHmm - (rows - 1) * overlapMm;
  return { cols, rows, tileWmm, tileHmm, overlapMm, totalWmm, totalHmm };
}

export async function renderDivideTiles(
  el: ImageElement,
  labelDither: DitherMode,
  density: number
): Promise<{ tiles: RenderedTile[]; contactSheet: HTMLCanvasElement; histogram: number[] }> {
  const div = el.image.divide!;
  const { cols, rows, tileWmm, tileHmm, overlapMm } = computeDivideLayout(el, div);
  const scale = DOTS_PER_MM;
  const marginDots = div.regMarks || div.tileLabels ? Math.round(2.8 * scale) : 0;

  const tileTotalW = Math.min(MAX_WIDTH_DOTS, Math.round(tileWmm * scale));
  const tileTotalH = Math.round(tileHmm * scale);
  const printableW = Math.max(32, tileTotalW - marginDots * 2);
  const printableH = Math.max(32, tileTotalH - marginDots * 2);
  const overlapDots = Math.round(overlapMm * scale);

  const masterW = cols * printableW - (cols - 1) * overlapDots;
  const masterH = rows * printableH - (rows - 1) * overlapDots;

  const { canvas: masterCanvas, histogram } = await processImageElementToCanvas(
    el,
    Math.min(4000, masterW),
    Math.min(4000, masterH),
    labelDither,
    density
  );
  const ratioX = masterCanvas.width / masterW;
  const ratioY = masterCanvas.height / masterH;

  const tiles: RenderedTile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = document.createElement('canvas');
      tile.width = tileTotalW;
      tile.height = tileTotalH;
      const tCtx = tile.getContext('2d')!;
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, tileTotalW, tileTotalH);

      const srcX = c * (printableW - overlapDots) * ratioX;
      const srcY = r * (printableH - overlapDots) * ratioY;
      tCtx.imageSmoothingEnabled = false;
      tCtx.drawImage(masterCanvas, srcX, srcY, printableW * ratioX, printableH * ratioY, marginDots, marginDots, printableW, printableH);

      if (div.regMarks && marginDots >= 14) {
        tCtx.strokeStyle = '#000000';
        tCtx.lineWidth = Math.max(2, Math.round(0.22 * scale));
        const len = Math.round(marginDots * 0.65);
        const corners = [
          [marginDots, marginDots, -1, -1],
          [tileTotalW - marginDots, marginDots, 1, -1],
          [marginDots, tileTotalH - marginDots, -1, 1],
          [tileTotalW - marginDots, tileTotalH - marginDots, 1, 1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          tCtx.beginPath();
          tCtx.moveTo(cx, cy);
          tCtx.lineTo(cx + dx * len, cy);
          tCtx.moveTo(cx, cy);
          tCtx.lineTo(cx, cy + dy * len);
          tCtx.stroke();
        }
      }

      if (div.tileLabels && marginDots >= 16) {
        tCtx.fillStyle = '#000000';
        tCtx.font = `700 ${Math.max(16, Math.round(marginDots * 0.56))}px "IBM Plex Mono", monospace`;
        tCtx.textAlign = 'center';
        tCtx.textBaseline = 'middle';
        tCtx.fillText(`R${r + 1},C${c + 1} · ${r * cols + c + 1}/${rows * cols}`, tileTotalW / 2, marginDots / 2);
      }

      tiles.push({ row: r, col: c, canvas: tile, widthDots: tileTotalW, heightDots: tileTotalH, wMm: tileWmm, hMm: tileHmm });
    }
  }

  const gap = Math.round(3 * scale);
  const sheetW = cols * tileTotalW + (cols + 1) * gap;
  const sheetH = rows * tileTotalH + (rows + 1) * gap;
  const maxSheetEdge = 1800;
  const ds = Math.min(1, maxSheetEdge / Math.max(sheetW, sheetH));
  const contactSheet = document.createElement('canvas');
  contactSheet.width = Math.max(1, Math.round(sheetW * ds));
  contactSheet.height = Math.max(1, Math.round(sheetH * ds));
  const sCtx = contactSheet.getContext('2d')!;
  sCtx.fillStyle = '#e5e7eb';
  sCtx.fillRect(0, 0, contactSheet.width, contactSheet.height);
  sCtx.imageSmoothingEnabled = false;

  for (const t of tiles) {
    const px = Math.round((gap + t.col * (tileTotalW + gap)) * ds);
    const py = Math.round((gap + t.row * (tileTotalH + gap)) * ds);
    const pw = Math.round(tileTotalW * ds);
    const ph = Math.round(tileTotalH * ds);
    sCtx.drawImage(t.canvas, px, py, pw, ph);
    sCtx.strokeStyle = '#6b7280';
    sCtx.lineWidth = 1;
    sCtx.strokeRect(px, py, pw, ph);
  }

  return { tiles, contactSheet, histogram };
}

/**
 * Single authoritative label rasterizer for Text, Counter, Barcode/QR, Shape, Image, Markdown, and Vector SVG.
 * Renders at exact effScale = DOTS_PER_MM * scaleFactor (never upscales vector/text/SVG).
 */
export async function renderScene(
  scene: LabelScene,
  options: {
    scaleFactor?: number;
    copyIndex?: number;
    serialNumber?: string | null;
    selectedImageId?: string | null;
    isDraft?: boolean;
  } = {}
): Promise<RenderResult> {
  const scaleFactor = options.scaleFactor ?? 0.5;
  const copyIndex = options.copyIndex ?? 0;
  const serialNumber = options.serialNumber ?? null;
  const isDraft = Boolean(options.isDraft);
  const effScale = DOTS_PER_MM * scaleFactor;
  const warnings: Record<string, string[]> = {};

  const renderSingleLabel = async (wMm: number, hMm: number) => {
    const wPx = Math.max(16, Math.round(wMm * effScale));
    const hPx = Math.max(16, Math.round(hMm * effScale));
    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, wPx, hPx);

    let histogram: number[] | undefined;

    for (const el of scene.elements) {
      if (el.visible === false) continue;

      ctx.save();
      ctx.globalAlpha = typeof el.opacity === 'number' ? Math.max(0.05, Math.min(1, el.opacity)) : 1;

      const ex = (el.x || 0) * effScale;
      const ey = (el.y || 0) * effScale;
      const ew = Math.max(1, (el.w ?? 42) * effScale);
      const eh = Math.max(1, (el.h ?? 6) * effScale);
      const angle = ((el.angle || 0) * Math.PI) / 180;

      if (el.type === 'image') {
        try {
          const { canvas: imgCanvas, histogram: hist } = await processImageElementToCanvas(
            el,
            ew,
            eh,
            scene.dither,
            scene.density
          );
          if (options.selectedImageId === el.id) histogram = hist;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(imgCanvas, ex, ey, ew, eh);
        } catch {
          drawMissingAssetPlaceholder(ctx, ex, ey, ew, eh, el.asset?.missing ? 'MISSING IMG' : 'IMAGE ERR', effScale);
        }
        ctx.restore();
        continue;
      }

      if (angle !== 0) {
        const cx = ex + ew / 2;
        const cy = ey + (el.type === 'text' || el.type === 'counter' ? (((el.h || el.size || 6)) * effScale) / 2 : eh / 2);
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.translate(-cx + ex, -cy + ey);
      } else {
        ctx.translate(ex, ey);
      }

      // Render shared Box & Rule Decoration if enabled on this element
      const elDeco = el.type !== 'markdown' ? el.decoration : undefined;
      const hasActiveDeco = Boolean(
        elDeco &&
          (elDeco.invert ||
            elDeco.background.enabled ||
            elDeco.border.enabled ||
            elDeco.barLeft.enabled ||
            elDeco.barRight.enabled ||
            elDeco.barBefore.enabled ||
            elDeco.barAfter.enabled)
      );
      if (elDeco && hasActiveDeco) {
        const dm = computeDecoMetrics(elDeco, effScale);
        const decoBoxH =
          el.type === 'text' || el.type === 'counter'
            ? Math.max(eh, (el.size || 4) * effScale * 1.4 + dm.insetTop + dm.insetBottom)
            : eh;
        renderElementDecorations(ctx, 0, 0, ew, decoBoxH, elDeco, dm, false, ew - dm.insetLeft - dm.insetRight);
        ctx.translate(dm.insetLeft, dm.insetTop);
        const innerW = Math.max(8, ew - dm.insetLeft - dm.insetRight);
        const innerH = Math.max(8, decoBoxH - dm.insetTop - dm.insetBottom);
        if (el.type === 'text') {
          const t = el as TextElement;
          const res = drawStyledText(ctx, t.text, innerW, {
            fontSizePx: (t.size || 4) * effScale,
            fontFamily: t.fontRef?.family || t.font || 'Plus Jakarta Sans',
            weight: t.weight ?? (t.bold ? 700 : 400),
            italic: t.italic,
            align: t.align || 'left',
            vAlign: t.vAlign || 'top',
            lineHeight: t.lineHeight || 1.2,
            trackingPx: (t.tracking || 0) * effScale,
            wrap: t.wrap !== false,
            shrinkToFit: Boolean(t.shrinkToFit),
            paddingPx: 0,
            border: false,
            borderWidthPx: 0,
            borderRadiusPx: 0,
            invert: elDeco.invert ? true : Boolean(t.invert),
            skipBg: true,
            boxHPx: innerH,
          });
          if (res.warnings.length > 0) warnings[t.id] = res.warnings;
          ctx.restore();
          continue;
        } else if (el.type === 'counter') {
          const c = el as CounterElement;
          const stamped = resolveCounterText(c, copyIndex, serialNumber);
          const res = drawStyledText(ctx, stamped, innerW, {
            fontSizePx: (c.size || 3) * effScale,
            fontFamily: c.fontRef?.family || c.font || 'IBM Plex Mono',
            weight: c.weight ?? (c.bold ? 700 : 400),
            italic: c.italic,
            align: c.align || 'center',
            vAlign: c.vAlign || 'top',
            lineHeight: c.lineHeight || 1.2,
            trackingPx: (c.tracking || 0) * effScale,
            wrap: c.wrap !== false,
            shrinkToFit: Boolean(c.shrinkToFit),
            paddingPx: 0,
            border: false,
            borderWidthPx: 0,
            borderRadiusPx: 0,
            invert: elDeco.invert ? true : Boolean(c.invert),
            skipBg: true,
            boxHPx: innerH,
          });
          if (res.warnings.length > 0) warnings[c.id] = res.warnings;
          ctx.restore();
          continue;
        } else if (el.type === 'shape') {
          drawShape(ctx, { ...(el as ShapeElement), w: innerW / effScale, h: innerH / effScale }, effScale);
          ctx.restore();
          continue;
        } else if (el.type === 'barcode') {
          const bc = await renderBarcodeCanvas(el as BarcodeElement, innerW, innerH);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(bc, 0, 0, innerW, innerH);
          ctx.restore();
          continue;
        } else if (el.type === 'svg') {
          try {
            const svgCanvas = await renderSvgElementToCanvas(el as SvgElement, innerW, innerH, scene.dither, scene.density);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(svgCanvas, 0, 0, innerW, innerH);
          } catch {
            drawMissingAssetPlaceholder(ctx, 0, 0, innerW, innerH, 'SVG ERR', effScale);
          }
          ctx.restore();
          continue;
        }
      }

      if (el.type === 'text') {
        const t = el as TextElement;
        const padPx = (t.padding ?? (t.border || t.invert ? Math.max(0.6, t.size * 0.16) : 0)) * effScale;
        const res = drawStyledText(ctx, t.text, ew, {
          fontSizePx: (t.size || 4) * effScale,
          fontFamily: t.fontRef?.family || t.font || 'Plus Jakarta Sans',
          weight: t.weight ?? (t.bold ? 700 : 400),
          italic: t.italic,
          align: t.align || 'left',
          vAlign: t.vAlign || 'top',
          lineHeight: t.lineHeight || 1.2,
          trackingPx: (t.tracking || 0) * effScale,
          wrap: t.wrap !== false,
          shrinkToFit: Boolean(t.shrinkToFit),
          paddingPx: padPx,
          border: t.border,
          borderWidthPx: (t.borderWidth || 0.25) * effScale,
          borderRadiusPx: (t.borderRadius || 0) * effScale,
          invert: t.invert,
          boxHPx: t.h ? t.h * effScale : undefined,
        });
        if (res.warnings.length > 0) warnings[t.id] = res.warnings;
      } else if (el.type === 'counter') {
        const c = el as CounterElement;
        const stamped = resolveCounterText(c, copyIndex, serialNumber);
        const padPx = (c.padding ?? (c.border || c.invert ? Math.max(0.6, c.size * 0.16) : 0)) * effScale;
        const res = drawStyledText(ctx, stamped, ew, {
          fontSizePx: (c.size || 3) * effScale,
          fontFamily: c.fontRef?.family || c.font || 'IBM Plex Mono',
          weight: c.weight ?? (c.bold ? 700 : 400),
          italic: c.italic,
          align: c.align || 'center',
          vAlign: c.vAlign || 'top',
          lineHeight: c.lineHeight || 1.2,
          trackingPx: (c.tracking || 0) * effScale,
          wrap: c.wrap !== false,
          shrinkToFit: Boolean(c.shrinkToFit),
          paddingPx: padPx,
          border: c.border,
          borderWidthPx: (c.borderWidth || 0.25) * effScale,
          borderRadiusPx: (c.borderRadius || 0) * effScale,
          invert: c.invert,
          boxHPx: c.h ? c.h * effScale : undefined,
        });
        if (res.warnings.length > 0) warnings[c.id] = res.warnings;
      } else if (el.type === 'shape') {
        drawShape(ctx, el as ShapeElement, effScale);
      } else if (el.type === 'barcode') {
        const bEl = el as BarcodeElement;
        const bWarnings: string[] = [];
        if (bEl.x < 1.5 || bEl.x + bEl.w > scene.label.w - 1.5) {
          bWarnings.push('Quiet zone below 1.5 mm at label edge — scanners may fail.');
        }
        if (bEl.format === 'qr' && Math.min(bEl.w, bEl.h || bEl.w) < 12) {
          bWarnings.push('QR code under 12 mm may lose scan reliability.');
        } else if (bEl.format !== 'qr' && bEl.w < 18) {
          bWarnings.push('Narrow 1D barcode (< 18 mm) may fail optical scans.');
        }
        if (bEl.invert) {
          bWarnings.push('Inverted barcode polarity — verify scanner supports light-on-dark.');
        }
        if (bWarnings.length > 0) warnings[bEl.id] = bWarnings;
        const bc = await renderBarcodeCanvas(bEl, ew, eh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bc, 0, 0, ew, eh);
      } else if (el.type === 'markdown') {
        const mdEl = el as MarkdownElement;
        const dyn = mdEl.styles?.container?.dynamic;
        const shouldReflow = Boolean(
          dyn && dyn.mode !== 'off' && (dyn.timing === 'live' || !isDraft)
        );
        let obstacles: ObstacleRectPx[] = [];
        if (shouldReflow && dyn) {
          const pxFactor = Math.max(0.18, effScale / 5.2);
          const pad = Math.max(0, (dyn.clearancePx ?? 8) * pxFactor * 0.4);
          for (const sib of scene.elements) {
            if (sib.id === mdEl.id || sib.visible === false) continue;
            const sx = (sib.x || 0) * effScale;
            const sy = (sib.y || 0) * effScale;
            const sw = Math.max(1, (sib.w ?? 20) * effScale);
            const sh = Math.max(
              1,
              ((sib.type === 'text' || sib.type === 'counter' ? (sib.h || sib.size || 6) : (sib.h ?? 6)) * effScale)
            );
            const sAngle = ((sib.angle || 0) * Math.PI) / 180;
            let ox = sx;
            let oy = sy;
            let ow = sw;
            let oh = sh;
            if (Math.abs(sAngle) > 0.001) {
              const cos = Math.abs(Math.cos(sAngle));
              const sin = Math.abs(Math.sin(sAngle));
              ow = sw * cos + sh * sin;
              oh = sw * sin + sh * cos;
              ox = sx + sw / 2 - ow / 2;
              oy = sy + sh / 2 - oh / 2;
            }
            const lx = ox - ex - pad;
            const ly = oy - ey - pad;
            const lw = ow + pad * 2;
            const lh = oh + pad * 2;
            if (lx < ew && lx + lw > 0 && ly < eh && ly + lh > 0) {
              obstacles.push({ x: lx, y: ly, w: lw, h: lh });
            }
          }
        }
        const mdCanvas = renderMarkdownElementToCanvas(mdEl, ew, eh, effScale, obstacles);
        ctx.drawImage(mdCanvas, 0, 0, ew, eh);
      } else if (el.type === 'svg') {
        try {
          const svgCanvas = await renderSvgElementToCanvas(el as SvgElement, ew, eh, scene.dither, scene.density);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(svgCanvas, 0, 0, ew, eh);
        } catch {
          drawMissingAssetPlaceholder(ctx, 0, 0, ew, eh, 'SVG ERR', effScale);
        }
      }

      ctx.restore();
    }

    // Final label-level 1-bit quantization so text/markdown/shapes/barcodes/SVG match exact burn density
    const fullImg = ctx.getImageData(0, 0, wPx, hPx);
    ditherImageData(fullImg, 'threshold', scene.density, 0);
    ctx.putImageData(fullImg, 0, 0);

    return { canvas, fullImg, histogram };
  };

  if (scene.nup?.enabled) {
    const nup = scene.nup;
    const cols = Math.max(1, Math.min(6, Math.round(nup.cols || 1)));
    const rows = Math.max(1, Math.min(10, Math.round(nup.rows || 1)));
    const tileW = Math.max(8, Math.min(MAX_WIDTH_MM, nup.tileW || 16));
    const tileH = Math.max(8, Math.min(200, nup.tileH || 25));
    const gutter = Math.max(0, Math.min(10, nup.gutterMm || 2));

    const sheetWmm = Math.min(MAX_WIDTH_MM, cols * tileW + (cols - 1) * gutter);
    const sheetHmm = Math.min(200, rows * tileH + (rows - 1) * gutter);

    const { canvas: tileCanvas, histogram } = await renderSingleLabel(scene.label.w, scene.label.h);
    const sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = Math.max(16, Math.round(sheetWmm * effScale));
    sheetCanvas.height = Math.max(16, Math.round(sheetHmm * effScale));
    const sCtx = sheetCanvas.getContext('2d')!;
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

    const twPx = Math.round(tileW * effScale);
    const thPx = Math.round(tileH * effScale);
    const gPx = Math.round(gutter * effScale);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = c * (twPx + gPx);
        const dy = r * (thPx + gPx);
        if (dx + twPx > sheetCanvas.width + 2) continue;
        sCtx.imageSmoothingEnabled = false;
        sCtx.drawImage(tileCanvas, dx, dy, twPx, thPx);

        if (nup.cutLines) {
          sCtx.strokeStyle = '#000000';
          sCtx.lineWidth = Math.max(1, Math.round(0.15 * effScale));
          sCtx.setLineDash([Math.max(4, Math.round(1.2 * effScale)), Math.max(4, Math.round(1.2 * effScale))]);
          sCtx.strokeRect(dx, dy, twPx, thPx);
          sCtx.setLineDash([]);
        }
      }
    }

    return {
      canvas: sheetCanvas,
      inkCanvas: buildInkLayerFromMono(sheetCanvas),
      widthDots: Math.round(sheetWmm * DOTS_PER_MM),
      heightDots: Math.round(sheetHmm * DOTS_PER_MM),
      isContactSheet: false,
      histogram,
      warnings,
    };
  }

  const { canvas, fullImg, histogram } = await renderSingleLabel(scene.label.w, scene.label.h);
  return {
    canvas,
    inkCanvas: buildInkLayerFromImageData(fullImg),
    widthDots: Math.round(scene.label.w * DOTS_PER_MM),
    heightDots: Math.round(scene.label.h * DOTS_PER_MM),
    isContactSheet: false,
    histogram,
    warnings,
  };
}

export async function computeTrimmedHeightMm(scene: LabelScene): Promise<number> {
  const res = await renderScene({ ...scene, nup: { ...scene.nup, enabled: false } }, { scaleFactor: 0.25 });
  const ctx = res.canvas.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, res.canvas.width, res.canvas.height);
  let maxY = 0;
  for (let y = height - 1; y >= 0; y--) {
    let found = false;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4] < 128) {
        maxY = y;
        found = true;
        break;
      }
    }
    if (found) break;
  }
  const padMm = 2.5;
  const hMm = maxY / (DOTS_PER_MM * 0.25) + padMm;
  return Math.max(10, Math.min(200, Math.round(hMm * 10) / 10));
}

export function makeThumbnailDataUrl(sourceCanvas: HTMLCanvasElement, maxSize = 72): string {
  const scale = Math.min(1, maxSize / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  return c.toDataURL('image/png');
}

export function encodeGsV0(canvas: HTMLCanvasElement): { bytes: Uint8Array; widthBytes: number; heightDots: number } {
  const w = canvas.width;
  const h = canvas.height;
  const widthBytes = Math.ceil(w / 8);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h).data;

  const header = new Uint8Array([
    0x1d,
    0x76,
    0x30,
    0x00,
    widthBytes & 0xff,
    (widthBytes >> 8) & 0xff,
    h & 0xff,
    (h >> 8) & 0xff,
  ]);
  const payload = new Uint8Array(widthBytes * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const lum = img[(y * w + x) * 4];
      if (lum < 128) {
        const byteIdx = y * widthBytes + (x >> 3);
        payload[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  const bytes = new Uint8Array(header.length + payload.length);
  bytes.set(header, 0);
  bytes.set(payload, header.length);
  return { bytes, widthBytes, heightDots: h };
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode canvas PNG'));
    }, 'image/png');
  });
}
