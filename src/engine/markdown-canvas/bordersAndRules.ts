import { resolveBorderSides } from '../../markdown/themes';
import type {
  BorderSides,
  BorderStyleKind,
  CornerStyleKind,
  ElementDecoration,
  RuleDecorationStyle,
} from '../../markdown/types';
import {
  canvasLineCap,
  createThermalFillStyle,
  createThermalGreyStrokeStyle,
} from './patterns';

/** Trace square, chamfered/beveled, or rounded rectangle path snapped cleanly to dots. */
export function traceBoxPath(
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

export function drawRoundedRectPath(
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
export function strokeRuleSegment(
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
export function drawDecorationBorder(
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
export function drawStyledBorder(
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
