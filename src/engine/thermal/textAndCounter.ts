import type { CounterElement, VerticalAlign } from '../../types/studio';
import { roundRectCanvas } from './shapeRenderer';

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

export function measureWithTracking(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
  if (!trackingPx || Math.abs(trackingPx) < 0.01) return ctx.measureText(text).width;
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * trackingPx;
}

export function fillTextWithTracking(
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

export interface TextDrawOpts {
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

export function drawStyledText(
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
