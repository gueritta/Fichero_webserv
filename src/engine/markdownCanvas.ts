import { parseMarkdown } from '../markdown/parser';
import { resolveElementDecoration } from '../markdown/themes';
import type {
  InlineNode,
  MdBlockNode,
  StyleTargetKey,
  TextAlignKind,
} from '../markdown/types';
import type { MarkdownElement } from '../types/studio';
import { drawRoundedRectPath, drawStyledBorder, strokeRuleSegment } from './markdown-canvas/bordersAndRules';
import { computeDecoMetrics, renderElementDecorations, type DecoMetrics } from './markdown-canvas/decorations';
import { createThermalFillStyle, isDarkColor, resolveFont } from './markdown-canvas/patterns';
import {
  computeFreeBand,
  fillAlignedLine,
  fillTrackedText,
  inlineToPlain,
  layoutFlowLines,
  measureTrackedText,
  type ObstacleRectPx,
} from './markdown-canvas/textFlow';

export type { ObstacleRectPx, DecoMetrics };
export { createThermalFillStyle, computeDecoMetrics, renderElementDecorations };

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
