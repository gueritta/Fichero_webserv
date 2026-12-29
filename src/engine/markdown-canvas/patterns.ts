import { hexToLuma } from '../../markdown/themes';
import type {
  ElementStyleRule,
  FillPatternKind,
  LineCapKind,
  StyleTargetKey,
} from '../../markdown/types';
import type { MarkdownElement } from '../../types/studio';

// 4x4 Bayer ordered threshold matrix (0..15) for printer-safe 1-bit dithering
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

export function canvasLineCap(cap?: LineCapKind): CanvasLineCap {
  if (cap === 'square') return 'square';
  if (cap === 'rounded') return 'round';
  return 'butt';
}

/**
 * Generates a pure 1-bit CanvasPattern for fills or strokes so grey density (0–100%)
 * and hatch/checkerboard/dot patterns survive the final label-level 1-bit threshold pass.
 */
export function createThermalFillStyle(
  ctx: CanvasRenderingContext2D,
  greyPercent: number,
  pattern: FillPatternKind,
  onDark: boolean
): string | CanvasPattern {
  const g = Math.max(0, Math.min(100, greyPercent));
  const fg = onDark ? '#ffffff' : '#000000';
  const bg = onDark ? '#000000' : '#ffffff';

  if (g >= 96) return fg;
  if (g <= 2) return bg;

  const patCanvas = document.createElement('canvas');
  let size = 4;
  if (pattern === 'hatch-diag' || pattern === 'hatch-cross') {
    size = g >= 65 ? 4 : g >= 35 ? 6 : 8;
  } else if (pattern === 'dots') {
    size = g >= 65 ? 3 : g >= 35 ? 4 : 6;
  } else if (pattern === 'checkerboard') {
    size = g >= 60 ? 2 : g >= 30 ? 4 : 6;
  }

  patCanvas.width = size;
  patCanvas.height = size;
  const pCtx = patCanvas.getContext('2d')!;
  pCtx.fillStyle = bg;
  pCtx.fillRect(0, 0, size, size);
  pCtx.fillStyle = fg;

  if (pattern === 'solid' || pattern === 'dither-ordered') {
    const cutoff = Math.round((g / 100) * 16);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (BAYER_4X4[y * 4 + x] < cutoff) {
          pCtx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else if (pattern === 'checkerboard') {
    const half = Math.max(1, Math.floor(size / 2));
    pCtx.fillRect(0, 0, half, half);
    pCtx.fillRect(half, half, half, half);
  } else if (pattern === 'hatch-diag') {
    const strokeW = g >= 70 ? 2 : 1;
    for (let i = 0; i < size; i++) {
      pCtx.fillRect(i, (size - 1 - i) % size, strokeW, 1);
    }
  } else if (pattern === 'hatch-cross') {
    for (let i = 0; i < size; i++) {
      pCtx.fillRect(i, i, 1, 1);
      pCtx.fillRect(i, size - 1 - i, 1, 1);
    }
  } else if (pattern === 'dots') {
    const dotSize = g >= 70 ? 2 : 1;
    pCtx.fillRect(0, 0, dotSize, dotSize);
    if (size >= 4 && g >= 40) {
      const m = Math.floor(size / 2);
      pCtx.fillRect(m, m, dotSize, dotSize);
    }
  }

  return ctx.createPattern(patCanvas, 'repeat') || fg;
}

export function createThermalGreyStrokeStyle(
  ctx: CanvasRenderingContext2D,
  hexColor: string,
  containerDark: boolean
): string | CanvasPattern {
  const luma = hexToLuma(hexColor || '#000000');
  const grey = containerDark
    ? Math.round(Math.max(0, Math.min(100, (luma / 255) * 100)))
    : Math.round(Math.max(0, Math.min(100, (1 - luma / 255) * 100)));
  return createThermalFillStyle(ctx, grey, 'dither-ordered', containerDark);
}

export function resolveFont(
  el: MarkdownElement,
  role: Exclude<StyleTargetKey, 'container'>,
  rule: ElementStyleRule
): string {
  const roleFont = el.roleFonts?.[role];
  if (roleFont?.family) return `"${roleFont.family}", "${rule.fontFamily}", system-ui, sans-serif`;
  return `"${rule.fontFamily}", system-ui, sans-serif`;
}

export function isDarkColor(color: string): boolean {
  const c = (color || '').trim().toLowerCase();
  if (!c || c === 'transparent' || c === 'none') return false;
  return hexToLuma(c) < 110;
}
