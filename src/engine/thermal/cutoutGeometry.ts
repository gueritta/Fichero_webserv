import type { CutoutPoint, ImageCutout, ImageCutoutPreset } from '../../types/studio';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Generate normalized [0..1] polygon vertices for any simple cutout form. */
export function getCutoutPresetPoints(shape: ImageCutoutPreset, radius = 0.16): CutoutPoint[] {
  switch (shape) {
    case 'rect':
      return [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ];
    case 'rounded': {
      const r = Math.max(0.02, Math.min(0.49, radius));
      const pts: CutoutPoint[] = [];
      const steps = 6;
      const corners: Array<{ cx: number; cy: number; start: number }> = [
        { cx: 1 - r, cy: r, start: -Math.PI / 2 },
        { cx: 1 - r, cy: 1 - r, start: 0 },
        { cx: r, cy: 1 - r, start: Math.PI / 2 },
        { cx: r, cy: r, start: Math.PI },
      ];
      for (const c of corners) {
        for (let i = 0; i <= steps; i++) {
          const a = c.start + (i / steps) * (Math.PI / 2);
          pts.push({ x: clamp01(c.cx + Math.cos(a) * r), y: clamp01(c.cy + Math.sin(a) * r) });
        }
      }
      return pts;
    }
    case 'circle': {
      const pts: CutoutPoint[] = [];
      const count = 32;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        pts.push({
          x: clamp01(0.5 + Math.cos(a) * 0.5),
          y: clamp01(0.5 + Math.sin(a) * 0.5),
        });
      }
      return pts;
    }
    case 'trapezoid':
      return [
        { x: 0.16, y: 0 },
        { x: 0.84, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ];
    case 'triangle':
      return [
        { x: 0.5, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ];
    case 'diamond':
      return [
        { x: 0.5, y: 0 },
        { x: 1, y: 0.5 },
        { x: 0.5, y: 1 },
        { x: 0, y: 0.5 },
      ];
    case 'hexagon': {
      const pts: CutoutPoint[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        pts.push({
          x: clamp01(0.5 + Math.cos(a) * 0.5),
          y: clamp01(0.5 + Math.sin(a) * 0.5),
        });
      }
      return pts;
    }
    default:
      return [];
  }
}

/** Return the active polygon vertices in normalized [0..1] space, or null when no cutout is active. */
export function getEffectiveCutoutPolygon(cutout?: ImageCutout | null): CutoutPoint[] | null {
  if (!cutout || cutout.shape === 'none') return null;
  if (cutout.points && cutout.points.length >= 3) {
    return cutout.points;
  }
  const preset = getCutoutPresetPoints(cutout.shape, cutout.radius);
  return preset.length >= 3 ? preset : null;
}

/** Build a clean default ImageCutout config for a given preset. */
export function createCutoutFromPreset(
  shape: ImageCutoutPreset,
  prev?: ImageCutout
): ImageCutout {
  if (shape === 'none') {
    return { shape: 'none', mode: prev?.mode || 'keep', outlineMm: prev?.outlineMm || 0 };
  }
  const radius = prev?.radius ?? 0.16;
  const keepEditablePts =
    shape === 'trapezoid' || shape === 'triangle' || shape === 'diamond' || shape === 'hexagon' || shape === 'rect';
  return {
    shape,
    radius,
    mode: prev?.mode || 'keep',
    outlineMm: prev?.outlineMm ?? 0,
    points: keepEditablePts ? getCutoutPresetPoints(shape, radius) : undefined,
  };
}

/** Whether the cutout shape exposes direct vertex handles on the live canvas editor. */
export function isPolygonEditableCutout(cutout?: ImageCutout | null): boolean {
  if (!cutout || cutout.shape === 'none') return false;
  if (cutout.points && cutout.points.length >= 3) return true;
  return cutout.shape !== 'circle' && cutout.shape !== 'rounded';
}

/** Trace a crisp Canvas2D path for an ImageCutout inside box (x, y, w, h). */
export function traceCutoutPath(
  ctx: CanvasRenderingContext2D,
  cutout: ImageCutout,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  if (!cutout || cutout.shape === 'none') return false;

  if (cutout.shape === 'circle' && (!cutout.points || cutout.points.length < 3)) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
    ctx.closePath();
    return true;
  }

  if (cutout.shape === 'rounded' && (!cutout.points || cutout.points.length < 3)) {
    const rRatio = Math.max(0, Math.min(0.5, cutout.radius ?? 0.16));
    const r = Math.min(w, h) * rRatio;
    ctx.beginPath();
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
    return true;
  }

  const pts = getEffectiveCutoutPolygon(cutout);
  if (!pts || pts.length < 3) return false;
  ctx.beginPath();
  ctx.moveTo(x + pts[0].x * w, y + pts[0].y * h);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(x + pts[i].x * w, y + pts[i].y * h);
  }
  ctx.closePath();
  return true;
}

/** Build an SVG path data string for normalized [0..1] cutout scaled to (w, h). */
export function buildCutoutSvgPath(cutout: ImageCutout, w: number, h: number): string {
  if (!cutout || cutout.shape === 'none') return '';
  if (cutout.shape === 'circle' && (!cutout.points || cutout.points.length < 3)) {
    const rx = w / 2;
    const ry = h / 2;
    return `M ${rx} 0 A ${rx} ${ry} 0 1 0 ${rx} ${h} A ${rx} ${ry} 0 1 0 ${rx} 0 Z`;
  }
  if (cutout.shape === 'rounded' && (!cutout.points || cutout.points.length < 3)) {
    const r = Math.min(w, h) * Math.max(0, Math.min(0.5, cutout.radius ?? 0.16));
    return `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  }
  const pts = getEffectiveCutoutPolygon(cutout);
  if (!pts || pts.length < 3) return '';
  return (
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * w).toFixed(2)} ${(p.y * h).toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

/**
 * Exact horizontal scanline interval [minX, maxX] occupied by a polygon inside vertical band [y0, y1].
 * Checks both vertices inside [y0, y1] and edge intersections with y = y0 and y = y1 (plus midpoint fallback).
 * Returns null if the polygon does not intersect the vertical band at all.
 */
export function computePolygonXInterval(
  poly: ReadonlyArray<CutoutPoint>,
  y0: number,
  y1: number
): [number, number] | null {
  const n = poly.length;
  if (n < 3) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  const include = (x: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  };

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];

    // Vertex inside band
    if (a.y >= y0 && a.y <= y1) {
      include(a.x);
    }

    const ay = a.y;
    const by = b.y;
    if (Math.abs(by - ay) < 1e-6) continue;

    // Edge crossing y0
    if ((ay <= y0 && by >= y0) || (by <= y0 && ay >= y0)) {
      const t = (y0 - ay) / (by - ay);
      if (t >= 0 && t <= 1) include(a.x + (b.x - a.x) * t);
    }

    // Edge crossing y1
    if ((ay <= y1 && by >= y1) || (by <= y1 && ay >= y1)) {
      const t = (y1 - ay) / (by - ay);
      if (t >= 0 && t <= 1) include(a.x + (b.x - a.x) * t);
    }
  }

  // Also test if band lies strictly inside a horizontal polygon slice (no edge crossing needed)
  if (!Number.isFinite(minX)) {
    const ym = (y0 + y1) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      if ((a.y <= ym && b.y > ym) || (b.y <= ym && a.y > ym)) {
        const t = (ym - a.y) / (b.y - a.y);
        include(a.x + (b.x - a.x) * t);
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
  return [minX, maxX];
}
