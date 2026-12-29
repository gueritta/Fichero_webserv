import type { ShapeElement } from '../../types/studio';

export function roundRectCanvas(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

export function drawShape(ctx: CanvasRenderingContext2D, el: ShapeElement, scale: number) {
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
