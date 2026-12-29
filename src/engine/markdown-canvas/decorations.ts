import { resolveBorderSides } from '../../markdown/themes';
import type { ElementDecoration, RuleDecorationStyle } from '../../markdown/types';
import { createThermalFillStyle } from './patterns';
import { drawDecorationBorder, strokeRuleSegment, traceBoxPath } from './bordersAndRules';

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
