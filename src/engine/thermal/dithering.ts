import type { DitherMode, DitherOptions } from '../../types/studio';

export interface DitherModelMeta {
  id: DitherMode;
  label: string;
  shortDesc: string;
  kind: 'threshold' | 'diffusion' | 'ordered' | 'halftone' | 'noise';
}

export const DITHER_MODELS: readonly DitherModelMeta[] = [
  { id: 'threshold', label: 'Threshold', shortDesc: 'Crisp logo & line art', kind: 'threshold' },
  { id: 'floyd', label: 'Floyd-Steinberg', shortDesc: 'Balanced photo diffusion', kind: 'diffusion' },
  { id: 'atkinson', label: 'Atkinson', shortDesc: 'High-contrast Mac thermal', kind: 'diffusion' },
  { id: 'sierra-lite', label: 'Sierra Lite', shortDesc: 'Fast, airy portrait grains', kind: 'diffusion' },
  { id: 'jjn', label: 'Jarvis-Judice-Ninke', shortDesc: 'Smooth wide midtone kernel', kind: 'diffusion' },
  { id: 'bayer', label: 'Ordered Bayer', shortDesc: 'Retro cross-hatch matrix', kind: 'ordered' },
  { id: 'halftone', label: 'Halftone Screen', shortDesc: 'Angled newspaper dots', kind: 'halftone' },
  { id: 'noise', label: 'Grain Noise', shortDesc: 'Organic stippled film', kind: 'noise' },
];

export const VALID_DITHER_MODES = new Set<DitherMode>(DITHER_MODELS.map((m) => m.id));

export function normalizeDitherMode(value: unknown, fallback: DitherMode = 'floyd'): DitherMode {
  if (typeof value === 'string' && VALID_DITHER_MODES.has(value as DitherMode)) {
    return value as DitherMode;
  }
  return fallback;
}

export function isDiffusionModel(mode: DitherMode): boolean {
  return mode === 'floyd' || mode === 'atkinson' || mode === 'sierra-lite' || mode === 'jjn';
}

/**
 * FR-1 density render-match:
 * Density 1 = lightest burn (higher luminance required to turn black -> fewer dots)
 * Density 6 = neutral default (threshold 128)
 * Density 10 = heaviest burn (lower threshold -> darker/fatter blacks)
 */
export function densityToThreshold(density: number, bias = 0): number {
  const d = Math.max(1, Math.min(10, density || 6));
  const base = 128 + (d - 6) * 14;
  return Math.max(16, Math.min(240, base + bias));
}

export function densityToFloydGain(density: number, bias = 0): number {
  const d = Math.max(1, Math.min(10, density || 6));
  return (d - 6) * 11 + bias * 0.7;
}

export function applySharpen(luma: Float32Array<ArrayBuffer>, w: number, h: number): Float32Array<ArrayBuffer> {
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

// Precomputed recursive Bayer matrices (2x2, 4x4, 8x8) normalized to [0..1)
function buildBayerMatrix(size: 2 | 4 | 8): Float32Array {
  let mat = [0];
  let cur = 1;
  while (cur < size) {
    const next = new Array<number>(cur * cur * 4);
    for (let y = 0; y < cur; y++) {
      for (let x = 0; x < cur; x++) {
        const v = mat[y * cur + x] * 4;
        next[y * (cur * 2) + x] = v;
        next[y * (cur * 2) + x + cur] = v + 2;
        next[(y + cur) * (cur * 2) + x] = v + 3;
        next[(y + cur) * (cur * 2) + x + cur] = v + 1;
      }
    }
    mat = next;
    cur *= 2;
  }
  const denom = size * size;
  return Float32Array.from(mat, (v) => (v + 0.5) / denom);
}

const BAYER_CACHE: Record<2 | 4 | 8, Float32Array> = {
  2: buildBayerMatrix(2),
  4: buildBayerMatrix(4),
  8: buildBayerMatrix(8),
};

interface KernelTap {
  dx: number;
  dy: number;
  weight: number;
}

const DIFFUSION_KERNELS: Record<'floyd' | 'atkinson' | 'sierra-lite' | 'jjn', readonly KernelTap[]> = {
  floyd: [
    { dx: 1, dy: 0, weight: 7 / 16 },
    { dx: -1, dy: 1, weight: 3 / 16 },
    { dx: 0, dy: 1, weight: 5 / 16 },
    { dx: 1, dy: 1, weight: 1 / 16 },
  ],
  // Classic Atkinson drops 2/8 of quantization error for crisp thermal highlights & shadows
  atkinson: [
    { dx: 1, dy: 0, weight: 1 / 8 },
    { dx: 2, dy: 0, weight: 1 / 8 },
    { dx: -1, dy: 1, weight: 1 / 8 },
    { dx: 0, dy: 1, weight: 1 / 8 },
    { dx: 1, dy: 1, weight: 1 / 8 },
    { dx: 0, dy: 2, weight: 1 / 8 },
  ],
  'sierra-lite': [
    { dx: 1, dy: 0, weight: 2 / 4 },
    { dx: -1, dy: 1, weight: 1 / 4 },
    { dx: 0, dy: 1, weight: 1 / 4 },
  ],
  jjn: [
    { dx: 1, dy: 0, weight: 7 / 48 },
    { dx: 2, dy: 0, weight: 5 / 48 },
    { dx: -2, dy: 1, weight: 3 / 48 },
    { dx: -1, dy: 1, weight: 5 / 48 },
    { dx: 0, dy: 1, weight: 7 / 48 },
    { dx: 1, dy: 1, weight: 5 / 48 },
    { dx: 2, dy: 1, weight: 3 / 48 },
    { dx: -2, dy: 2, weight: 1 / 48 },
    { dx: -1, dy: 2, weight: 3 / 48 },
    { dx: 0, dy: 2, weight: 5 / 48 },
    { dx: 1, dy: 2, weight: 3 / 48 },
    { dx: 2, dy: 2, weight: 1 / 48 },
  ],
};

// Fast deterministic pixel hash in [0..1) for reproducible grain noise
function hashNoise01(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Authoritative 1-bit dithering pass writing directly into RGBA `out` buffer.
 * Supports 8 distinct models with per-model options while preserving identical
 * baseline output for 'threshold' and 'floyd'.
 */
export function applyDitherToLuma(
  luma: Float32Array<ArrayBuffer>,
  out: Uint8ClampedArray,
  w: number,
  h: number,
  mode: DitherMode,
  density: number,
  thresholdBias = 0,
  invert = false,
  options?: DitherOptions,
  explicitThreshold?: number
): void {
  const n = w * h;
  const dark = invert ? 255 : 0;
  const light = invert ? 0 : 255;

  if (mode === 'threshold') {
    const thVal = explicitThreshold ?? densityToThreshold(density, thresholdBias);
    for (let i = 0; i < n; i++) {
      const v = luma[i] < thVal ? dark : light;
      const p = i * 4;
      out[p] = v;
      out[p + 1] = v;
      out[p + 2] = v;
      out[p + 3] = 255;
    }
    return;
  }

  if (mode === 'bayer') {
    const bSize: 2 | 4 | 8 = options?.bayerSize === 2 || options?.bayerSize === 8 ? options.bayerSize : 4;
    const mat = BAYER_CACHE[bSize];
    const spread = Math.max(0, Math.min(150, options?.spread ?? 100)) / 100;
    const gain = densityToFloydGain(density, thresholdBias);
    const amp = 255 * spread;
    for (let y = 0; y < h; y++) {
      const my = (y % bSize) * bSize;
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const m = mat[my + (x % bSize)] - 0.5;
        const v = luma[i] - gain + m * amp < 128 ? dark : light;
        const p = i * 4;
        out[p] = v;
        out[p + 1] = v;
        out[p + 2] = v;
        out[p + 3] = 255;
      }
    }
    return;
  }

  if (mode === 'halftone') {
    const cell = Math.max(2, Math.min(14, options?.dotSize ?? 5));
    const rad = ((options?.angleDeg ?? 45) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const shape = options?.dotShape || 'circle';
    const gain = densityToFloydGain(density, thresholdBias);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const u = (x * cosA + y * sinA) / cell;
        const v = (-x * sinA + y * cosA) / cell;
        // Center-relative cell coordinates in [-0.5, 0.5]
        const fu = u - Math.floor(u) - 0.5;
        const fv = v - Math.floor(v) - 0.5;
        let spot: number;
        if (shape === 'diamond') {
          spot = Math.abs(fu) + Math.abs(fv); // 0..1
        } else if (shape === 'line') {
          spot = Math.abs(fv) * 2; // 0..1 parallel ruling screen
        } else {
          spot = Math.min(1, Math.hypot(fu, fv) * 1.41421356); // 0..1 circle dot
        }
        const darkness = Math.max(0, Math.min(1, 1 - (luma[i] - gain) / 255));
        const val = spot < darkness ? dark : light;
        const p = i * 4;
        out[p] = val;
        out[p + 1] = val;
        out[p + 2] = val;
        out[p + 3] = 255;
      }
    }
    return;
  }

  if (mode === 'noise') {
    const spread = Math.max(0, Math.min(150, options?.spread ?? 100)) / 100;
    const seed = options?.seed ?? 1337;
    const gain = densityToFloydGain(density, thresholdBias);
    const amp = 220 * spread;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const n01 = hashNoise01(x, y, seed) - 0.5;
        const v = luma[i] - gain + n01 * amp < 128 ? dark : light;
        const p = i * 4;
        out[p] = v;
        out[p + 1] = v;
        out[p + 2] = v;
        out[p + 3] = 255;
      }
    }
    return;
  }

  // Error diffusion models: floyd, atkinson, sierra-lite, jjn
  const kernel = DIFFUSION_KERNELS[mode];
  const strength = Math.max(0, Math.min(150, options?.strength ?? 100)) / 100;
  const serpentine = Boolean(options?.serpentine);
  const gain = densityToFloydGain(density, thresholdBias);
  if (gain !== 0) {
    for (let i = 0; i < n; i++) {
      const s = luma[i] - gain;
      luma[i] = s < 0 ? 0 : s > 255 ? 255 : s;
    }
  }

  for (let y = 0; y < h; y++) {
    const row = y * w;
    const reverse = serpentine && (y & 1) === 1;
    const dir = reverse ? -1 : 1;
    const xStart = reverse ? w - 1 : 0;
    const xEnd = reverse ? -1 : w;
    for (let x = xStart; x !== xEnd; x += dir) {
      const i = row + x;
      const oldP = luma[i];
      const newP = oldP < 128 ? 0 : 255;
      const err = (oldP - newP) * strength;
      for (let k = 0; k < kernel.length; k++) {
        const tap = kernel[k];
        const nx = x + tap.dx * dir;
        const ny = y + tap.dy;
        if (nx >= 0 && nx < w && ny < h) {
          luma[ny * w + nx] += err * tap.weight;
        }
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

export function ditherImageData(
  imgData: ImageData,
  mode: DitherMode,
  density: number,
  thresholdBias = 0,
  skipWhiteAlpha = false,
  explicitThreshold?: number,
  options?: DitherOptions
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

  applyDitherToLuma(luma, data, w, h, mode, density, thresholdBias, false, options, explicitThreshold);
}

export function buildInkLayerFromImageData(srcData: ImageData): HTMLCanvasElement {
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

export function buildInkLayerFromMono(monoCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const srcCtx = monoCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, monoCanvas.width, monoCanvas.height);
  return buildInkLayerFromImageData(srcData);
}

export function applyInvertToCanvas(canvas: HTMLCanvasElement): void {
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
