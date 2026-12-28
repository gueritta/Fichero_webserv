import { parseMarkdown } from '../markdown/parser';
import { hexToLuma, resolveBorderSides, resolveElementDecoration } from '../markdown/themes';
import type {
  BorderSides,
  BorderStyleKind,
  CornerStyleKind,
  ElementDecoration,
  ElementStyleRule,
  FillPatternKind,
  InlineNode,
  LineCapKind,
  MdBlockNode,
  RuleDecorationStyle,
  StyleTargetKey,
  TextAlignKind,
} from '../markdown/types';
import type { MarkdownElement } from '../types/studio';

export interface ObstacleRectPx {
  x: number;
  y: number;
  w: number;
  h: number;
}

// 4x4 Bayer ordered threshold matrix (0..15) for printer-safe 1-bit dithering
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function canvasLineCap(cap?: LineCapKind): CanvasLineCap {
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

function createThermalGreyStrokeStyle(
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

function inlineToPlain(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text' || n.type === 'code') return n.value;
      if (n.type === 'link') return inlineToPlain(n.label);
      return inlineToPlain(n.children);
    })
    .join('');
}

function measureTrackedText(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) return ctx.measureText(text).width;
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * trackingPx;
}

function fillTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: CanvasTextAlign
) {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const totalW = measureTrackedText(ctx, text, trackingPx);
  let cursor = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  ctx.textAlign = 'left';
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + trackingPx;
  }
}

function fillAlignedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  spanX: number,
  spanW: number,
  y: number,
  trackingPx: number,
  align: TextAlignKind,
  isLastLine: boolean
) {
  if (align === 'justify' && !isLastLine) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      const wordsW = words.reduce((sum, w) => sum + measureTrackedText(ctx, w, trackingPx), 0);
      const extraSpace = Math.max(0, spanW - wordsW);
      const gap = extraSpace / (words.length - 1);
      if (gap <= measureTrackedText(ctx, ' ', trackingPx) * 4.5) {
        let cursor = spanX;
        ctx.textAlign = 'left';
        for (const w of words) {
          fillTrackedText(ctx, w, cursor, y, trackingPx, 'left');
          cursor += measureTrackedText(ctx, w, trackingPx) + gap;
        }
        return;
      }
    }
  }
  const cAlign: CanvasTextAlign = align === 'justify' ? 'left' : align;
  const anchorX =
    cAlign === 'center' ? spanX + spanW / 2 : cAlign === 'right' ? spanX + spanW : spanX;
  fillTrackedText(ctx, text, anchorX, y, trackingPx, cAlign);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, trackingPx: number): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (cur && measureTrackedText(ctx, candidate, trackingPx) > maxW) {
      lines.push(cur);
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Compute the widest unobstructed horizontal span inside [bx, bx + bw] for vertical band [y, y + h]. */
function computeFreeBand(
  bx: number,
  bw: number,
  y: number,
  h: number,
  obstacles: ObstacleRectPx[],
  minSpanW: number
): { spanX: number; spanW: number; blockedPushToY: number | null } {
  const overlapping = obstacles.filter(
    (o) => o.y < y + h && o.y + o.h > y && o.x < bx + bw && o.x + o.w > bx
  );
  if (overlapping.length === 0) {
    return { spanX: bx, spanW: bw, blockedPushToY: null };
  }

  const intervals = overlapping
    .map((o) => [Math.max(bx, o.x), Math.min(bx + bw, o.x + o.w)] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const iv of intervals) {
    if (merged.length === 0 || iv[0] > merged[merged.length - 1][1]) {
      merged.push([iv[0], iv[1]]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
  }

  let bestX = bx;
  let bestW = 0;
  let cursor = bx;
  for (const [start, end] of merged) {
    if (start - cursor > bestW) {
      bestX = cursor;
      bestW = start - cursor;
    }
    cursor = Math.max(cursor, end);
  }
  if (bx + bw - cursor > bestW) {
    bestX = cursor;
    bestW = bx + bw - cursor;
  }

  if (bestW >= minSpanW) {
    return { spanX: bestX, spanW: bestW, blockedPushToY: null };
  }
  const pushTo = Math.max(...overlapping.map((o) => o.y + o.h));
  return { spanX: bx, spanW: bw, blockedPushToY: pushTo };
}

/** Flow words dynamically line-by-line around obstacles in wrap or push mode. */
function layoutFlowLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  bx: number,
  bw: number,
  startY: number,
  lineH: number,
  trackingPx: number,
  mode: 'off' | 'wrap' | 'push',
  obstacles: ObstacleRectPx[],
  minSpanW: number,
  maxY: number
): Array<{ text: string; spanX: number; spanW: number; y: number; isLastLine: boolean }> {
  if (mode === 'off' || obstacles.length === 0) {
    const raw = wrapLines(ctx, text, bw, trackingPx);
    return raw.map((ln, idx) => ({
      text: ln,
      spanX: bx,
      spanW: bw,
      y: startY + idx * lineH,
      isLastLine: idx === raw.length - 1,
    }));
  }

  const words = (text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [{ text: '', spanX: bx, spanW: bw, y: startY, isLastLine: true }];
  }

  const placed: Array<{ text: string; spanX: number; spanW: number; y: number; isLastLine: boolean }> = [];
  let y = startY;
  let wi = 0;
  let guard = 0;

  while (wi < words.length && y < maxY + lineH && guard < 400) {
    guard++;

    if (mode === 'push') {
      const hit = obstacles.filter(
        (o) => o.y < y + lineH && o.y + o.h > y && o.x < bx + bw && o.x + o.w > bx
      );
      if (hit.length > 0) {
        y = Math.max(...hit.map((o) => o.y + o.h));
        continue;
      }
      let cur = '';
      while (wi < words.length) {
        const cand = cur ? `${cur} ${words[wi]}` : words[wi];
        if (cur && measureTrackedText(ctx, cand, trackingPx) > bw) break;
        cur = cand;
        wi++;
      }
      placed.push({ text: cur, spanX: bx, spanW: bw, y, isLastLine: wi >= words.length });
      y += lineH;
      continue;
    }

    const band = computeFreeBand(bx, bw, y, lineH, obstacles, minSpanW);
    if (band.blockedPushToY !== null) {
      y = Math.max(y + lineH * 0.5, band.blockedPushToY);
      continue;
    }
    let cur = '';
    while (wi < words.length) {
      const cand = cur ? `${cur} ${words[wi]}` : words[wi];
      if (cur && measureTrackedText(ctx, cand, trackingPx) > band.spanW) break;
      cur = cand;
      wi++;
    }
    placed.push({ text: cur, spanX: band.spanX, spanW: band.spanW, y, isLastLine: wi >= words.length });
    y += lineH;
  }

  return placed;
}

/** Trace square, chamfered/beveled, or rounded rectangle path snapped cleanly to dots. */
function traceBoxPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cornerStyle: CornerStyleKind,
  radiusDots: number
) {
  const r = cornerStyle === 'square' ? 0 : Math.max(0, Math.min(Math.round(radiusDots), Math.floor(Math.min(w, h) / 2)));
  ctx.beginPath();
  if (r <= 0.5) {
    ctx.rect(x, y, w, h);
    ctx.closePath();
    return;
  }
  if (cornerStyle === 'chamfer') {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.lineTo(x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.lineTo(x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.lineTo(x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.closePath();
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  traceBoxPath(ctx, x, y, w, h, r > 0.5 ? 'rounded' : 'square', r);
}

function applyDash(ctx: CanvasRenderingContext2D, style: BorderStyleKind, lineW: number) {
  if (style === 'dashed') ctx.setLineDash([Math.max(3, lineW * 4), Math.max(2, lineW * 3)]);
  else if (style === 'dotted') ctx.setLineDash([Math.max(1, lineW * 1.25), Math.max(2, lineW * 2)]);
  else ctx.setLineDash([]);
}

function applyRuleDash(ctx: CanvasRenderingContext2D, rule: RuleDecorationStyle, lw: number) {
  const d0 = Math.max(1, Math.round(rule.dash?.[0] ?? 4));
  const d1 = Math.max(1, Math.round(rule.dash?.[1] ?? 2));
  if (rule.style === 'dashed' || rule.style === 'scissors') {
    ctx.setLineDash([d0, d1]);
  } else if (rule.style === 'dotted') {
    ctx.setLineDash([Math.max(1, Math.min(lw, d0)), Math.max(2, d1)]);
  } else if (rule.style === 'dash-dot') {
    ctx.setLineDash([d0, d1, Math.max(1, Math.round(lw)), d1]);
  } else {
    ctx.setLineDash([]);
  }
}

/** Draw tiny crisp 1-bit scissors mark for `scissors` cut lines. */
function drawScissorsGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, lw: number, onDark: boolean) {
  const r = Math.max(2.2, lw * 1.25);
  ctx.save();
  ctx.strokeStyle = onDark ? '#ffffff' : '#000000';
  ctx.lineWidth = Math.max(1, Math.min(2, lw * 0.7));
  ctx.setLineDash([]);
  // Two small handle rings
  ctx.beginPath();
  ctx.arc(x + r, y - r * 0.85, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r, y + r * 0.85, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  // Crossed blades
  ctx.beginPath();
  ctx.moveTo(x + r * 1.45, y - r * 0.45);
  ctx.lineTo(x + r * 4.1, y + r * 0.7);
  ctx.moveTo(x + r * 1.45, y + r * 0.45);
  ctx.lineTo(x + r * 4.1, y - r * 0.7);
  ctx.stroke();
  ctx.restore();
}

/** Trace a wavy/zigzag path from (x1, y1) to (x2, y2). */
function traceWavySegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lw: number
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.max(1.5, Math.min(5, lw * 1.35));
  const step = Math.max(4, amp * 2.4);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  let dist = 0;
  let flip = 1;
  while (dist < len) {
    dist = Math.min(len, dist + step);
    const t = dist / len;
    const mid = dist - step * 0.5;
    if (mid > 0 && mid < len) {
      const mt = mid / len;
      ctx.lineTo(x1 + dx * mt + nx * amp * flip, y1 + dy * mt + ny * amp * flip);
    }
    ctx.lineTo(x1 + dx * t, y1 + dy * t);
    flip = -flip;
  }
}

/**
 * Draw any single straight segment using the full unified RuleDecorationStyle
 * (solid, dashed, dotted, double, dash-dot, wavy, scissors + grey dither + cap).
 */
function strokeRuleSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rule: RuleDecorationStyle,
  onDark: boolean
) {
  if (!rule.enabled) return;
  const lw = Math.max(1, Math.round(rule.widthDots));
  const stroke = createThermalFillStyle(ctx, rule.grey, 'dither-ordered', onDark);
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineCap = canvasLineCap(rule.cap);

  if (rule.style === 'double') {
    const sub = Math.max(1, Math.floor(lw * 0.38));
    const offset = Math.max(sub * 1.2, lw * 0.34);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    ctx.lineWidth = sub;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x1 + nx, y1 + ny);
    ctx.lineTo(x2 + nx, y2 + ny);
    ctx.moveTo(x1 - nx, y1 - ny);
    ctx.lineTo(x2 - nx, y2 - ny);
    ctx.stroke();
  } else if (rule.style === 'wavy') {
    ctx.lineWidth = Math.max(1, Math.min(lw, 3));
    ctx.setLineDash([]);
    traceWavySegment(ctx, x1, y1, x2, y2, lw);
    ctx.stroke();
  } else {
    let sx1 = x1;
    let sy1 = y1;
    if (rule.style === 'scissors' && Math.hypot(x2 - x1, y2 - y1) > 18) {
      drawScissorsGlyph(ctx, Math.min(x1, x2), Math.min(y1, y2), lw, onDark);
      const isHoriz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      if (isHoriz) sx1 += Math.max(10, lw * 5.2);
      else sy1 += Math.max(10, lw * 5.2);
    }
    ctx.lineWidth = lw;
    applyRuleDash(ctx, rule, lw);
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Draw unified 4-sided or per-side border supporting all line styles, dash patterns, corners, caps, and grey dithering. */
function drawDecorationBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  deco: ElementDecoration,
  onDark: boolean
) {
  const b = deco.border;
  if (!b.enabled || b.widthDots <= 0 || w <= 1 || h <= 1) return;
  const s = resolveBorderSides(b.sides);
  if (!s.top && !s.right && !s.bottom && !s.left) return;

  const lw = Math.max(1, Math.round(b.widthDots));
  const r = Math.max(0, Math.round(b.radiusDots || 0));

  // If all 4 sides active and style is solid/dashed/dotted/dash-dot/double with non-square corners, use box path
  if (s.top && s.right && s.bottom && s.left && b.style !== 'wavy' && b.style !== 'scissors') {
    const stroke = createThermalFillStyle(ctx, b.grey, 'dither-ordered', onDark);
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineCap = canvasLineCap(b.cap);
    const drawPass = (px: number, py: number, pw: number, ph: number, pr: number, passLw: number) => {
      if (pw <= 0.5 || ph <= 0.5) return;
      const half = passLw / 2;
      ctx.lineWidth = passLw;
      applyRuleDash(ctx, b, passLw);
      traceBoxPath(ctx, px + half, py + half, Math.max(0.5, pw - passLw), Math.max(0.5, ph - passLw), b.cornerStyle, Math.max(0, pr - half));
      ctx.stroke();
      ctx.setLineDash([]);
    };

    if (b.style === 'double') {
      const sub = Math.max(1, Math.floor(lw * 0.34));
      const gap = Math.max(sub * 1.2, lw * 0.32);
      const inset = sub + gap;
      drawPass(x, y, w, h, r, sub);
      drawPass(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset), sub);
    } else {
      drawPass(x, y, w, h, r, lw);
    }
    ctx.restore();
    return;
  }

  // Per-side segments (also used for wavy / scissors full boxes)
  const half = lw / 2;
  if (s.top) strokeRuleSegment(ctx, x, y + half, x + w, y + half, b, onDark);
  if (s.right) strokeRuleSegment(ctx, x + w - half, y, x + w - half, y + h, b, onDark);
  if (s.bottom) strokeRuleSegment(ctx, x, y + h - half, x + w, y + h - half, b, onDark);
  if (s.left) strokeRuleSegment(ctx, x + half, y, x + half, y + h, b, onDark);
}

/** Draw legacy container border (solid/dashed/dotted/double) with printer-safe grey dithering. */
function drawStyledBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  style: BorderStyleKind,
  widthPx: number,
  colorHex: string,
  sides: BorderSides | undefined,
  containerDark: boolean
) {
  if (style === 'none' || widthPx <= 0 || w <= 1 || h <= 1) return;
  const s = resolveBorderSides(sides);
  if (!s.top && !s.right && !s.bottom && !s.left) return;

  const strokeStyle = createThermalGreyStrokeStyle(ctx, colorHex, containerDark);
  ctx.save();
  ctx.strokeStyle = strokeStyle;

  const drawSinglePass = (px: number, py: number, pw: number, ph: number, pr: number, lw: number) => {
    if (pw <= 0.5 || ph <= 0.5) return;
    ctx.lineWidth = lw;
    applyDash(ctx, style, lw);
    if (s.top && s.right && s.bottom && s.left) {
      const half = lw / 2;
      drawRoundedRectPath(ctx, px + half, py + half, Math.max(0.5, pw - lw), Math.max(0.5, ph - lw), Math.max(0, pr - half));
      ctx.stroke();
    } else {
      const half = lw / 2;
      ctx.beginPath();
      if (s.top) { ctx.moveTo(px, py + half); ctx.lineTo(px + pw, py + half); }
      if (s.right) { ctx.moveTo(px + pw - half, py); ctx.lineTo(px + pw - half, py + ph); }
      if (s.bottom) { ctx.moveTo(px, py + ph - half); ctx.lineTo(px + pw, py + ph - half); }
      if (s.left) { ctx.moveTo(px + half, py); ctx.lineTo(px + half, py + ph); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };

  if (style === 'double') {
    const outerLw = Math.max(1, widthPx * 0.34);
    const gap = Math.max(outerLw * 1.15, widthPx * 0.32);
    const inset = outerLw + gap;
    drawSinglePass(x, y, w, h, radius, outerLw);
    drawSinglePass(
      x + (s.left ? inset : 0),
      y + (s.top ? inset : 0),
      w - (s.left ? inset : 0) - (s.right ? inset : 0),
      h - (s.top ? inset : 0) - (s.bottom ? inset : 0),
      Math.max(0, radius - inset),
      outerLw
    );
  } else {
    drawSinglePass(x, y, w, h, radius, Math.max(1, widthPx));
  }

  ctx.restore();
}

export interface DecoMetrics {
  padT: number;
  padR: number;
  padB: number;
  padL: number;
  borderW: number;
  leftBarW: number;
  leftBarGap: number;
  rightBarW: number;
  rightBarGap: number;
  beforeBarH: number;
  beforeBarGap: number;
  afterBarH: number;
  afterBarGap: number;
  insetLeft: number;
  insetRight: number;
  insetTop: number;
  insetBottom: number;
  marginTop: number;
  marginBottom: number;
}

export function computeDecoMetrics(deco: ElementDecoration, effScale: number): DecoMetrics {
  const s = resolveBorderSides(deco.border.sides);
  const borderW = deco.border.enabled ? Math.max(1, Math.round(deco.border.widthDots)) : 0;
  const padT = Math.round(Math.max(0, deco.paddingMm.top) * effScale);
  const padR = Math.round(Math.max(0, deco.paddingMm.right) * effScale);
  const padB = Math.round(Math.max(0, deco.paddingMm.bottom) * effScale);
  const padL = Math.round(Math.max(0, deco.paddingMm.left) * effScale);

  const leftBarW = deco.barLeft.enabled ? Math.max(1, Math.round(deco.barLeft.widthDots)) : 0;
  const leftBarGap = deco.barLeft.enabled ? Math.max(0, Math.round(deco.barLeft.offsetDots)) : 0;
  const rightBarW = deco.barRight.enabled ? Math.max(1, Math.round(deco.barRight.widthDots)) : 0;
  const rightBarGap = deco.barRight.enabled ? Math.max(0, Math.round(deco.barRight.offsetDots)) : 0;

  const beforeBarH = deco.barBefore.enabled ? Math.max(1, Math.round(deco.barBefore.widthDots)) : 0;
  const beforeBarGap = deco.barBefore.enabled ? Math.max(0, Math.round(deco.barBefore.offsetDots)) : 0;
  const afterBarH = deco.barAfter.enabled ? Math.max(1, Math.round(deco.barAfter.widthDots)) : 0;
  const afterBarGap = deco.barAfter.enabled ? Math.max(0, Math.round(deco.barAfter.offsetDots)) : 0;

  const bL = s.left ? borderW : 0;
  const bR = s.right ? borderW : 0;
  const bT = s.top ? borderW : 0;
  const bB = s.bottom ? borderW : 0;

  return {
    padT, padR, padB, padL,
    borderW,
    leftBarW, leftBarGap,
    rightBarW, rightBarGap,
    beforeBarH, beforeBarGap,
    afterBarH, afterBarGap,
    insetLeft: bL + padL + leftBarW + leftBarGap,
    insetRight: bR + padR + rightBarW + rightBarGap,
    insetTop: bT + padT + beforeBarH + beforeBarGap,
    insetBottom: bB + padB + afterBarH + afterBarGap,
    marginTop: Math.round(Math.max(0, deco.marginMm.top) * effScale),
    marginBottom: Math.round(Math.max(0, deco.marginMm.bottom) * effScale),
  };
}

/** Draw background fill/invert, border, left/right vertical bars, and before/after horizontal bars cumulatively. */
export function renderElementDecorations(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  deco: ElementDecoration,
  metrics: DecoMetrics,
  containerDark: boolean,
  contentWidthPx: number
): boolean {
  const effectiveDark = deco.invert ? !containerDark : containerDark;

  // 1. Background fill or invert swap
  if (deco.invert) {
    ctx.save();
    ctx.fillStyle = effectiveDark ? '#000000' : '#ffffff';
    traceBoxPath(ctx, boxX, boxY, boxW, boxH, deco.border.cornerStyle, deco.border.radiusDots);
    ctx.fill();
    ctx.restore();
  }
  if (deco.background.enabled) {
    ctx.save();
    ctx.fillStyle = createThermalFillStyle(ctx, deco.background.grey, deco.background.pattern, effectiveDark);
    traceBoxPath(ctx, boxX, boxY, boxW, boxH, deco.border.cornerStyle, deco.border.radiusDots);
    ctx.fill();
    ctx.restore();
  }

  // 2. Overall 4-sided (or per-side) border
  if (deco.border.enabled) {
    drawDecorationBorder(ctx, boxX, boxY, boxW, boxH, deco, effectiveDark);
  }

  const s = resolveBorderSides(deco.border.sides);
  const bL = s.left ? metrics.borderW : 0;
  const bR = s.right ? metrics.borderW : 0;
  const bT = s.top ? metrics.borderW : 0;
  const bB = s.bottom ? metrics.borderW : 0;

  // 3. Vertical left accent bar
  if (deco.barLeft.enabled) {
    const xBar = Math.round(boxX + bL + metrics.padL + metrics.leftBarW / 2);
    strokeRuleSegment(
      ctx,
      xBar,
      boxY + bT + metrics.padT,
      xBar,
      boxY + boxH - bB - metrics.padB,
      deco.barLeft,
      effectiveDark
    );
  }

  // 4. Vertical right sidebar
  if (deco.barRight.enabled) {
    const xBar = Math.round(boxX + boxW - bR - metrics.padR - metrics.rightBarW / 2);
    strokeRuleSegment(
      ctx,
      xBar,
      boxY + bT + metrics.padT,
      xBar,
      boxY + boxH - bB - metrics.padB,
      deco.barRight,
      effectiveDark
    );
  }

  // Helper for horizontal bar start/end X from span + align
  const horizSpan = (bar: RuleDecorationStyle): [number, number] => {
    const availX = boxX + metrics.insetLeft;
    const availW = Math.max(4, boxW - metrics.insetLeft - metrics.insetRight);
    let spanW = availW;
    if (bar.span === 'content') {
      spanW = Math.max(6, Math.min(availW, contentWidthPx));
    } else if (bar.span === 'custom') {
      const pct = Math.max(10, Math.min(100, bar.spanPercent ?? 60)) / 100;
      spanW = Math.max(6, availW * pct);
    }
    const align = bar.spanAlign || 'left';
    const startX =
      align === 'center' ? availX + (availW - spanW) / 2 : align === 'right' ? availX + availW - spanW : availX;
    return [startX, startX + spanW];
  };

  // 5. Horizontal bar before (overline)
  if (deco.barBefore.enabled) {
    const [x1, x2] = horizSpan(deco.barBefore);
    const yBar = Math.round(boxY + bT + metrics.padT + metrics.beforeBarH / 2);
    strokeRuleSegment(ctx, x1, yBar, x2, yBar, deco.barBefore, effectiveDark);
  }

  // 6. Horizontal bar after (underline)
  if (deco.barAfter.enabled) {
    const [x1, x2] = horizSpan(deco.barAfter);
    const yBar = Math.round(boxY + boxH - bB - metrics.padB - metrics.afterBarH / 2);
    strokeRuleSegment(ctx, x1, yBar, x2, yBar, deco.barAfter, effectiveDark);
  }

  return effectiveDark;
}

function resolveFont(
  el: MarkdownElement,
  role: Exclude<StyleTargetKey, 'container'>,
  rule: ElementStyleRule
): string {
  const roleFont = el.roleFonts?.[role];
  if (roleFont?.family) return `"${roleFont.family}", "${rule.fontFamily}", system-ui, sans-serif`;
  return `"${rule.fontFamily}", system-ui, sans-serif`;
}

function isDarkColor(color: string): boolean {
  const c = (color || '').trim().toLowerCase();
  if (!c || c === 'transparent' || c === 'none') return false;
  return hexToLuma(c) < 110;
}

/**
 * Renders a MarkdownElement into a 1-bit-ready canvas at exact native effScale dots/mm.
 * Every sub-element (h1–h6, paragraph, blockquote, list, code_block, hr, table) supports
 * composable ElementDecoration blocks (invert, background shade/patterns, paddingMm, marginMm,
 * 4-sided/per-side borders with square/chamfer/rounded corners, left/right vertical bars,
 * before/after horizontal bars with full/content/custom span, all 7 line styles, and grey dithering).
 */
export function renderMarkdownElementToCanvas(
  el: MarkdownElement,
  wPx: number,
  hPx: number,
  effScale: number,
  obstacles: ObstacleRectPx[] = []
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.round(wPx));
  canvas.height = Math.max(8, Math.round(hPx));
  const ctx = canvas.getContext('2d')!;

  const styleCfg = el.styles;
  const c = styleCfg.container;
  const pxFactor = Math.max(0.18, effScale / 5.2);

  // Outer container frame margin
  const marginX = Math.max(0, Math.min(canvas.width * 0.25, (c.marginX || 0) * pxFactor * 0.35));
  const marginY = Math.max(0, Math.min(canvas.height * 0.25, (c.marginY || 0) * pxFactor * 0.35));
  const frameX = marginX;
  const frameY = marginY;
  const frameW = Math.max(8, canvas.width - marginX * 2);
  const frameH = Math.max(8, canvas.height - marginY * 2);

  // White paper backing outside margin
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Container background & border
  const containerDark = isDarkColor(c.backgroundColor) || Boolean(el.invert);
  ctx.fillStyle = containerDark ? '#000000' : '#ffffff';
  const radiusPx = (c.borderRadius || 0) * pxFactor * 0.6;
  if (radiusPx > 0.5) {
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, radiusPx);
    ctx.fill();
  } else {
    ctx.fillRect(frameX, frameY, frameW, frameH);
  }

  const borderWpx = c.borderStyle !== 'none' && c.borderWidth > 0
    ? Math.max(c.borderStyle === 'double' ? 3 : 1, c.borderWidth * pxFactor * 0.5)
    : 0;
  drawStyledBorder(
    ctx,
    frameX,
    frameY,
    frameW,
    frameH,
    radiusPx,
    c.borderStyle,
    borderWpx,
    c.borderColor || '#000000',
    c.borderSides,
    containerDark
  );

  const padX = Math.max(2, Math.min(frameW * 0.25, (c.paddingX || 8) * pxFactor * 0.35));
  const padY = Math.max(2, Math.min(frameH * 0.25, (c.paddingY || 6) * pxFactor * 0.35));
  const contentX = frameX + padX + borderWpx * 0.5;
  const contentW = Math.max(8, frameW - (padX + borderWpx * 0.5) * 2);
  const gapPx = Math.max(1, (c.paragraphGap || 8) * pxFactor * 0.35);
  const containerAlign: TextAlignKind = c.textAlign || 'left';

  const dyn = c.dynamic;
  const flowMode = dyn && dyn.mode !== 'off' && obstacles.length > 0 ? dyn.mode : 'off';

  const blocks = parseMarkdown(el.source || '');
  let cursorY = frameY + padY + borderWpx * 0.5;

  const drawBlock = (block: MdBlockNode, bx: number, bw: number, inQuote = false) => {
    if (cursorY > frameY + frameH) return;

    if (block.type === 'heading') {
      const role = `h${block.level}` as Exclude<StyleTargetKey, 'container'>;
      const rule = styleCfg.elements[role];
      const deco = resolveElementDecoration(rule, role);
      const dm = computeDecoMetrics(deco, effScale);
      const fSize = Math.max(5, rule.fontSize * pxFactor * 0.52);
      const track = (rule.letterSpacing || 0) * pxFactor * 0.5;

      cursorY += inQuote ? 0 : dm.marginTop;
      ctx.font = `${Math.max(400, rule.fontWeight || 700)} ${fSize}px ${resolveFont(el, role, rule)}`;
      ctx.textBaseline = 'top';
      const innerX = bx + dm.insetLeft;
      const innerW = Math.max(8, bw - dm.insetLeft - dm.insetRight);
      const lineH = fSize * Math.max(1.0, rule.lineHeight || 1.2);
      const plain = inlineToPlain(block.children);
      const placed = layoutFlowLines(
        ctx,
        plain,
        innerX,
        innerW,
        cursorY + dm.insetTop,
        lineH,
        track,
        flowMode,
        obstacles,
        fSize * 3.5,
        frameY + frameH
      );
      const startY = placed.length > 0 ? placed[0].y - dm.insetTop : cursorY;
      const textEndY = placed.length > 0 ? placed[placed.length - 1].y + lineH : cursorY + dm.insetTop + lineH;
      const blockH = Math.max(lineH + dm.insetTop + dm.insetBottom, textEndY + dm.insetBottom - startY);
      const maxLineW = placed.reduce((m, ln) => Math.max(m, measureTrackedText(ctx, ln.text, track)), 0);

      const effDark = renderElementDecorations(ctx, bx, startY, bw, blockH, deco, dm, containerDark, maxLineW);
      ctx.fillStyle = effDark ? '#ffffff' : '#000000';
      const align: TextAlignKind = rule.textAlign || containerAlign;
      placed.forEach((ln) => fillAlignedLine(ctx, ln.text, ln.spanX, ln.spanW, ln.y, track, align, ln.isLastLine));
      cursorY = startY + blockH + dm.marginBottom;
      return;
    }

    if (block.type === 'paragraph') {
      const rule = styleCfg.elements.body;
      const deco = resolveElementDecoration(rule, 'body');
      const dm = computeDecoMetrics(deco, effScale);
      const fSize = Math.max(4.5, rule.fontSize * pxFactor * 0.5);
      const track = (rule.letterSpacing || 0) * pxFactor * 0.5;

      cursorY += inQuote ? 0 : dm.marginTop;
      ctx.font = `${rule.fontWeight || 400} ${fSize}px ${resolveFont(el, 'body', rule)}`;
      ctx.textBaseline = 'top';
      const innerX = bx + dm.insetLeft;
      const innerW = Math.max(8, bw - dm.insetLeft - dm.insetRight);
      const lineH = fSize * Math.max(1.05, rule.lineHeight || 1.35);
      const placed = layoutFlowLines(
        ctx,
        inlineToPlain(block.children),
        innerX,
        innerW,
        cursorY + dm.insetTop,
        lineH,
        track,
        flowMode,
        obstacles,
        fSize * 3.5,
        frameY + frameH
      );
      if (placed.length > 0) {
        const startY = placed[0].y - dm.insetTop;
        const blockH = placed[placed.length - 1].y + lineH + dm.insetBottom - startY;
        const maxLineW = placed.reduce((m, ln) => Math.max(m, measureTrackedText(ctx, ln.text, track)), 0);
        const effDark = renderElementDecorations(ctx, bx, startY, bw, blockH, deco, dm, containerDark, maxLineW);
        ctx.fillStyle = effDark ? '#ffffff' : '#000000';
        const align: TextAlignKind = rule.textAlign !== 'left' ? rule.textAlign : containerAlign;
        placed.forEach((ln) => fillAlignedLine(ctx, ln.text, ln.spanX, ln.spanW, ln.y, track, align, ln.isLastLine));
        cursorY = startY + blockH + dm.marginBottom;
      }
      return;
    }

    if (block.type === 'blockquote') {
      const rule = styleCfg.elements.blockquote;
      const deco = resolveElementDecoration(rule, 'blockquote');
      const dm = computeDecoMetrics(deco, effScale);
      const startY = cursorY + dm.marginTop;
      const tempStart = startY + dm.insetTop;
      const childX = bx + dm.insetLeft;
      const childW = Math.max(8, bw - dm.insetLeft - dm.insetRight);
      cursorY = tempStart;

      // Render children cleanly onto a cleared pass so background/invert sits behind them
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const effDark = deco.invert ? !containerDark : containerDark;
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const ch of block.children) drawBlock(ch, childX, childW, true);
      const childEndY = cursorY;
      const childImg = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.putImageData(snap, 0, 0);

      const blockH = Math.max(10, childEndY + dm.insetBottom - startY);
      renderElementDecorations(ctx, bx, startY, bw, blockH, deco, dm, containerDark, childW);

      const sc = document.createElement('canvas');
      sc.width = canvas.width;
      sc.height = canvas.height;
      const scCtx = sc.getContext('2d')!;
      scCtx.putImageData(childImg, 0, 0);
      if (effDark !== containerDark) {
        scCtx.globalCompositeOperation = 'source-in';
        scCtx.fillStyle = effDark ? '#ffffff' : '#000000';
        scCtx.fillRect(0, 0, sc.width, sc.height);
      }
      ctx.drawImage(sc, 0, 0);

      cursorY = startY + blockH + dm.marginBottom;
      return;
    }

    if (block.type === 'list') {
      const rule = styleCfg.elements.list;
      const deco = resolveElementDecoration(rule, 'list');
      const dm = computeDecoMetrics(deco, effScale);
      const fSize = Math.max(4.5, rule.fontSize * pxFactor * 0.48);
      const lineH = fSize * Math.max(1.05, rule.lineHeight || 1.32);
      const indent = fSize * 1.35;
      ctx.font = `${rule.fontWeight || 400} ${fSize}px ${resolveFont(el, 'list', rule)}`;
      ctx.textBaseline = 'top';

      const startY = cursorY + dm.marginTop;
      let yRun = startY + dm.insetTop;
      let maxLineW = 0;
      const itemsPlaced: Array<{ marker: string; placed: ReturnType<typeof layoutFlowLines> }> = [];
      block.items.forEach((item, idx) => {
        const marker = block.ordered ? `${idx + 1}.` : '•';
        const placed = layoutFlowLines(
          ctx,
          inlineToPlain(item),
          bx + dm.insetLeft + indent,
          Math.max(8, bw - dm.insetLeft - dm.insetRight - indent),
          yRun,
          lineH,
          0,
          flowMode,
          obstacles,
          fSize * 3.5,
          frameY + frameH
        );
        if (placed.length > 0) {
          placed.forEach((ln) => {
            maxLineW = Math.max(maxLineW, indent + measureTrackedText(ctx, ln.text, 0));
          });
          yRun = placed[placed.length - 1].y + lineH + Math.max(1, fSize * 0.18);
        }
        itemsPlaced.push({ marker, placed });
      });

      const blockH = Math.max(lineH + dm.insetTop + dm.insetBottom, yRun + dm.insetBottom - startY);
      const effDark = renderElementDecorations(ctx, bx, startY, bw, blockH, deco, dm, containerDark, maxLineW);
      ctx.fillStyle = effDark ? '#ffffff' : '#000000';
      const align: TextAlignKind = rule.textAlign !== 'left' ? rule.textAlign : containerAlign;
      itemsPlaced.forEach(({ marker, placed }) => {
        if (placed.length > 0) {
          fillTrackedText(ctx, marker, placed[0].spanX - indent, placed[0].y, 0, 'left');
          placed.forEach((ln) => fillAlignedLine(ctx, ln.text, ln.spanX, ln.spanW, ln.y, 0, align, ln.isLastLine));
        }
      });

      cursorY = startY + blockH + dm.marginBottom;
      return;
    }

    if (block.type === 'code_block') {
      const rule = styleCfg.elements.code;
      const deco = resolveElementDecoration(rule, 'code');
      const dm = computeDecoMetrics(deco, effScale);
      const fSize = Math.max(4, rule.fontSize * pxFactor * 0.45);
      const lineH = fSize * Math.max(1.1, rule.lineHeight || 1.35);
      const lines = (block.value || '').split('\n');
      const startY = cursorY + dm.marginTop;
      const boxH = lines.length * lineH + dm.insetTop + dm.insetBottom;
      let drawY = startY;
      if (flowMode !== 'off') {
        const band = computeFreeBand(bx, bw, drawY, boxH, obstacles, bw * 0.45);
        if (band.blockedPushToY !== null) drawY = band.blockedPushToY;
      }

      ctx.font = `500 ${fSize}px ${resolveFont(el, 'code', rule)}`;
      const maxLineW = lines.reduce((m, ln) => Math.max(m, measureTrackedText(ctx, ln, 0)), 0);
      const effDark = renderElementDecorations(ctx, bx, drawY, bw, boxH, deco, dm, containerDark, maxLineW);
      ctx.fillStyle = effDark ? '#ffffff' : '#000000';
      ctx.textBaseline = 'top';
      lines.forEach((ln, idx) => fillTrackedText(ctx, ln, bx + dm.insetLeft, drawY + dm.insetTop + idx * lineH, 0, 'left'));
      cursorY = drawY + boxH + dm.marginBottom;
      return;
    }

    if (block.type === 'hr') {
      const rule = styleCfg.elements.hr;
      const deco = resolveElementDecoration(rule, 'hr');
      const dm = computeDecoMetrics(deco, effScale);
      const startY = cursorY + dm.marginTop;

      // HR uses its barAfter rule as primary divider, plus any additional box decorations enabled
      const hasPrimaryRule = deco.barAfter.enabled || deco.barBefore.enabled;
      const fallbackH = hasPrimaryRule ? 0 : Math.max(1, Math.round(rule.borderWidth || 1));
      const boxH = Math.max(
        Math.max(1, fallbackH),
        dm.insetTop + dm.insetBottom
      );
      renderElementDecorations(ctx, bx, startY, bw, boxH, deco, dm, containerDark, bw * 0.5);
      if (!hasPrimaryRule) {
        const effDark = deco.invert ? !containerDark : containerDark;
        strokeRuleSegment(
          ctx,
          bx + dm.insetLeft,
          startY + boxH / 2,
          bx + bw - dm.insetRight,
          startY + boxH / 2,
          {
            enabled: true,
            widthDots: Math.max(1, Math.round(rule.borderWidth || 1)),
            style: rule.borderStyle === 'none' ? 'solid' : rule.borderStyle,
            dash: [4, 2],
            grey: 100,
            offsetDots: 0,
            cap: 'flat',
          },
          effDark
        );
      }
      cursorY = startY + boxH + dm.marginBottom;
      return;
    }

    if (block.type === 'table') {
      const rule = styleCfg.elements.table;
      const deco = resolveElementDecoration(rule, 'table');
      const dm = computeDecoMetrics(deco, effScale);
      const cols = Math.max(1, block.headers.length);
      const tableX = bx + dm.insetLeft;
      const tableW = Math.max(12, bw - dm.insetLeft - dm.insetRight);
      const colW = tableW / cols;
      const fSize = Math.max(4, rule.fontSize * pxFactor * 0.44);
      const cellPad = Math.max(2, (rule.paddingX || 6) * pxFactor * 0.25);
      const rowH = fSize * 1.4 + cellPad * 2;
      const totalRows = 1 + block.rows.length;
      const startY = cursorY + dm.marginTop;
      const boxH = totalRows * rowH + dm.insetTop + dm.insetBottom;

      const effDark = renderElementDecorations(ctx, bx, startY, bw, boxH, deco, dm, containerDark, tableW);
      let yRun = startY + dm.insetTop;
      ctx.strokeStyle = createThermalFillStyle(ctx, deco.border.enabled ? deco.border.grey : 100, 'dither-ordered', effDark);
      ctx.lineWidth = Math.max(1, deco.border.enabled ? Math.min(3, Math.round(deco.border.widthDots)) : 1);
      ctx.textBaseline = 'middle';

      const drawRow = (cells: InlineNode[][], isHeader: boolean) => {
        ctx.font = `${isHeader ? 700 : 400} ${fSize}px ${resolveFont(el, 'table', rule)}`;
        if (isHeader) {
          ctx.fillStyle = effDark ? '#ffffff' : '#000000';
          ctx.fillRect(tableX, yRun, tableW, rowH);
        }
        cells.forEach((cell, ci) => {
          const cx = tableX + ci * colW;
          ctx.strokeRect(cx, yRun, colW, rowH);
          ctx.fillStyle = isHeader ? (effDark ? '#000000' : '#ffffff') : (effDark ? '#ffffff' : '#000000');
          const align = block.alignments[ci] || 'left';
          const ax = align === 'center' ? cx + colW / 2 : align === 'right' ? cx + colW - cellPad : cx + cellPad;
          fillTrackedText(ctx, inlineToPlain(cell), ax, yRun + rowH / 2, 0, align);
        });
        yRun += rowH;
      };

      drawRow(block.headers, true);
      block.rows.forEach((r) => drawRow(r, false));
      cursorY = startY + boxH + dm.marginBottom;
    }
  };

  for (const block of blocks) {
    drawBlock(block, contentX, contentW);
  }

  return canvas;
}
