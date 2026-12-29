import type { InlineNode, TextAlignKind } from '../../markdown/types';
import { computePolygonXInterval } from '../thermal/cutoutGeometry';

export interface ObstacleRectPx {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Optional exact polygon vertices in MD local px space (for image cutouts such as trapezoid/triangle). */
  polygon?: Array<{ x: number; y: number }>;
  /** Clearance padding in px applied around polygon slices. */
  padPx?: number;
}

export function inlineToPlain(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text' || n.type === 'code') return n.value;
      if (n.type === 'link') return inlineToPlain(n.label);
      return inlineToPlain(n.children);
    })
    .join('');
}

export function measureTrackedText(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) return ctx.measureText(text).width;
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * trackingPx;
}

export function fillTrackedText(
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

export function fillAlignedLine(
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

export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, trackingPx: number): string[] {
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

/** Compute the horizontal span [minX, maxX] occupied by an obstacle within vertical band [y, y + h]. */
function getObstacleBandInterval(o: ObstacleRectPx, y: number, h: number): [number, number] | null {
  if (o.polygon && o.polygon.length >= 3) {
    const pad = o.padPx ?? 0;
    const iv = computePolygonXInterval(o.polygon, y - pad, y + h + pad);
    if (!iv) return null;
    return [iv[0] - pad, iv[1] + pad];
  }
  if (o.y < y + h && o.y + o.h > y) {
    return [o.x, o.x + o.w];
  }
  return null;
}

/** Compute the widest unobstructed horizontal span inside [bx, bx + bw] for vertical band [y, y + h]. */
export function computeFreeBand(
  bx: number,
  bw: number,
  y: number,
  h: number,
  obstacles: ObstacleRectPx[],
  minSpanW: number
): { spanX: number; spanW: number; blockedPushToY: number | null } {
  const intervals: Array<[number, number]> = [];
  const overlapping: ObstacleRectPx[] = [];
  for (const o of obstacles) {
    const rawIv = getObstacleBandInterval(o, y, h);
    if (!rawIv) continue;
    if (rawIv[0] < bx + bw && rawIv[1] > bx) {
      overlapping.push(o);
      intervals.push([Math.max(bx, rawIv[0]), Math.min(bx + bw, rawIv[1])]);
    }
  }
  if (overlapping.length === 0) {
    return { spanX: bx, spanW: bw, blockedPushToY: null };
  }

  intervals.sort((a, b) => a[0] - b[0]);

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
export function layoutFlowLines(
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
      const hit = obstacles.filter((o) => {
        const iv = getObstacleBandInterval(o, y, lineH);
        return Boolean(iv && iv[0] < bx + bw && iv[1] > bx);
      });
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
