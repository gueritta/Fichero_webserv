import type { jsPDF } from 'jspdf';
import {
  MM_TO_PT,
  type BarcodeElement,
  type CounterElement,
  type LabelScene,
  type MarkdownElement,
  type SceneElement,
  type TextElement,
} from '../types/studio';
import { MAX_LABEL_HEIGHT_MM } from '../constants/studioConfig';
import { resolveCounterText } from '../engine/thermal/textAndCounter';

export interface PdfTextLayerOptions {
  /** Index of the printed copy (for counter/serial substitution). */
  copyIndex?: number;
  /** Printer serial number (for {serial} counter placeholders). */
  serialNumber?: string | null;
  /** Horizontal offset in mm (used to shift text into a split strip). */
  offsetXMm?: number;
  /** Vertical offset in mm (used for N-up tile placement). */
  offsetYMm?: number;
  /** Horizontal scale factor relative to scene.label.w (1 for single, totalW/labelW for split). */
  scaleX?: number;
  /** Vertical scale factor relative to scene.label.h (1 for single, stripH/labelH for split). */
  scaleY?: number;
  /** Visible clip bounds in output page mm (skip elements completely outside). */
  clipWidthMm?: number;
  clipHeightMm?: number;
}

function stripMarkdownToPlainLines(md: string): string[] {
  return md
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      // Skip horizontal rules & table separator lines
      if (/^([-*_])\1{2,}$/.test(trimmed)) return '';
      if (/^\|?[\s:|-]+\|?$/.test(trimmed) && trimmed.includes('-')) return '';
      return trimmed
        .replace(/^#{1,6}\s+/, '')
        .replace(/^>\s*/, '')
        .replace(/^[-*+]\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/_([^_]+)_/g, '$1')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/\|/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
    })
    .filter((l) => l.length > 0);
}

function resolvePdfFontStyle(weight?: number, italic?: boolean): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  const isBold = (weight ?? 400) >= 600;
  if (isBold && italic) return 'bolditalic';
  if (isBold) return 'bold';
  if (italic) return 'italic';
  return 'normal';
}

function intersectsPage(
  x: number,
  y: number,
  w: number,
  h: number,
  clipW: number,
  clipH: number
): boolean {
  return x + w >= -1 && x <= clipW + 1 && y + h >= -1 && y <= clipH + 1;
}

function drawInvisibleTextElement(
  doc: jsPDF,
  text: string,
  el: Pick<SceneElement, 'x' | 'y' | 'w' | 'h' | 'angle'>,
  opts: {
    fontSizeMm: number;
    weight?: number;
    italic?: boolean;
    align?: 'left' | 'center' | 'right';
    trackingMm?: number;
    lineHeight?: number;
    padMm?: number;
  },
  layer: Required<Pick<PdfTextLayerOptions, 'offsetXMm' | 'offsetYMm' | 'scaleX' | 'scaleY' | 'clipWidthMm' | 'clipHeightMm'>>
) {
  const clean = text.trim();
  if (!clean) return;

  const x = (el.x || 0) * layer.scaleX + layer.offsetXMm;
  const y = (el.y || 0) * layer.scaleY + layer.offsetYMm;
  const w = Math.max(1, (el.w ?? 20) * layer.scaleX);
  const h = Math.max(1, (el.h ?? Math.max(2, opts.fontSizeMm * 1.4)) * layer.scaleY);

  if (!intersectsPage(x, y, w, h, layer.clipWidthMm, layer.clipHeightMm)) return;

  const pad = (opts.padMm ?? 0) * Math.min(layer.scaleX, layer.scaleY);
  const innerW = Math.max(1, w - pad * 2);
  const align = opts.align || 'left';
  const fontSizePt = Math.max(2, Math.min(240, opts.fontSizeMm * layer.scaleY * MM_TO_PT * 1.05));
  const anchorX =
    align === 'center' ? x + w / 2 : align === 'right' ? x + w - pad : x + pad;
  const baselineY = y + pad + opts.fontSizeMm * layer.scaleY * 0.9;
  const lineHeightFactor = Math.max(0.9, Math.min(2.6, opts.lineHeight ?? 1.18));
  const charSpaceMm = (opts.trackingMm ?? 0) * layer.scaleX;
  const pdfAngle = -(el.angle || 0); // jsPDF rotates CCW, canvas/CSS rotates CW

  doc.setFont('helvetica', resolvePdfFontStyle(opts.weight, opts.italic));
  doc.setFontSize(fontSizePt);

  try {
    doc.text(clean, anchorX, baselineY, {
      align,
      baseline: 'alphabetic',
      maxWidth: innerW,
      lineHeightFactor,
      charSpace: charSpaceMm,
      angle: Math.abs(pdfAngle) > 0.01 ? pdfAngle : undefined,
      renderingMode: 'invisible',
    });
  } catch {
    // Fallback without angle/charSpace if a specific glyph or edge case triggers jsPDF error
    try {
      doc.text(clean, anchorX, baselineY, {
        align,
        maxWidth: innerW,
        renderingMode: 'invisible',
      });
    } catch {
      // skip safely so PDF export never fails
    }
  }
}

/**
 * Adds a real, selectable, searchable, copyable invisible PDF text layer
 * aligned with the full-resolution raster image for text, counter, markdown,
 * and barcode elements.
 */
export function addPdfTextLayer(
  doc: jsPDF,
  scene: LabelScene,
  options: PdfTextLayerOptions = {}
): void {
  const layer = {
    offsetXMm: options.offsetXMm ?? 0,
    offsetYMm: options.offsetYMm ?? 0,
    scaleX: options.scaleX ?? 1,
    scaleY: options.scaleY ?? 1,
    clipWidthMm: options.clipWidthMm ?? scene.label.w,
    clipHeightMm: options.clipHeightMm ?? scene.label.h,
  };
  const copyIndex = options.copyIndex ?? 0;
  const serialNumber = options.serialNumber ?? null;

  for (const el of scene.elements) {
    if (el.visible === false) continue;

    if (el.type === 'text') {
      const te = el as TextElement;
      drawInvisibleTextElement(
        doc,
        te.text || '',
        te,
        {
          fontSizeMm: te.size || 3.2,
          weight: te.weight,
          italic: te.italic,
          align: te.align,
          trackingMm: te.tracking,
          lineHeight: te.lineHeight,
          padMm: te.padding,
        },
        layer
      );
    } else if (el.type === 'counter') {
      const ce = el as CounterElement;
      const resolved = resolveCounterText(ce, copyIndex, serialNumber);
      drawInvisibleTextElement(
        doc,
        resolved,
        ce,
        {
          fontSizeMm: ce.size || 3.2,
          weight: ce.weight,
          italic: ce.italic,
          align: ce.align,
          padMm: 0.4,
        },
        layer
      );
    } else if (el.type === 'markdown') {
      const me = el as MarkdownElement;
      const lines = stripMarkdownToPlainLines(me.source || '');
      if (lines.length === 0) continue;

      const x = (me.x || 0) * layer.scaleX + layer.offsetXMm;
      const y = (me.y || 0) * layer.scaleY + layer.offsetYMm;
      const w = Math.max(2, (me.w ?? 40) * layer.scaleX);
      const h = Math.max(2, (me.h ?? 20) * layer.scaleY);
      if (!intersectsPage(x, y, w, h, layer.clipWidthMm, layer.clipHeightMm)) continue;

      const joined = lines.join('\n');
      const estSizeMm = Math.max(1.8, Math.min(4.2, (h / Math.max(lines.length * 1.45, 3))));
      drawInvisibleTextElement(
        doc,
        joined,
        me,
        {
          fontSizeMm: estSizeMm,
          weight: 400,
          align: 'left',
          lineHeight: 1.35,
          padMm: 0.6,
        },
        layer
      );
    } else if (el.type === 'barcode') {
      const be = el as BarcodeElement;
      const val = (be.data || '').trim();
      if (!val) continue;
      const x = (be.x || 0) * layer.scaleX + layer.offsetXMm;
      const y = (be.y || 0) * layer.scaleY + layer.offsetYMm;
      const w = Math.max(2, (be.w ?? 20) * layer.scaleX);
      const h = Math.max(2, (be.h ?? 10) * layer.scaleY);
      if (!intersectsPage(x, y, w, h, layer.clipWidthMm, layer.clipHeightMm)) continue;

      const fontSizeMm = Math.max(1.6, Math.min(2.8, h * 0.22));
      drawInvisibleTextElement(
        doc,
        val,
        {
          x: be.x,
          y: be.y + Math.max(0, (be.h ?? 10) - fontSizeMm * 1.2),
          w: be.w,
          h: fontSizeMm * 1.3,
          angle: be.angle,
        },
        {
          fontSizeMm,
          weight: 400,
          align: 'center',
        },
        layer
      );
    }
  }
}

/**
 * Adds the PDF text layer for either a single label or every tile of an N-up sheet.
 */
export function addPdfTextLayerForScene(
  doc: jsPDF,
  scene: LabelScene,
  pageWidthMm: number,
  pageHeightMm: number,
  copyIndex = 0,
  serialNumber: string | null = null
): void {
  if (scene.nup?.enabled) {
    const nup = scene.nup;
    const cols = Math.max(1, Math.min(6, Math.round(nup.cols || 1)));
    const rows = Math.max(1, Math.min(10, Math.round(nup.rows || 1)));
    const tileW = Math.max(8, Math.min(pageWidthMm, nup.tileW || 16));
    const tileH = Math.max(8, Math.min(MAX_LABEL_HEIGHT_MM, nup.tileH || 25));
    const gutter = Math.max(0, Math.min(10, nup.gutterMm || 2));
    const scaleX = tileW / Math.max(1, scene.label.w);
    const scaleY = tileH / Math.max(1, scene.label.h);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = c * (tileW + gutter);
        const dy = r * (tileH + gutter);
        if (dx + tileW > pageWidthMm + 2) continue;
        addPdfTextLayer(doc, scene, {
          copyIndex,
          serialNumber,
          offsetXMm: dx,
          offsetYMm: dy,
          scaleX,
          scaleY,
          clipWidthMm: pageWidthMm,
          clipHeightMm: pageHeightMm,
        });
      }
    }
    return;
  }

  addPdfTextLayer(doc, scene, {
    copyIndex,
    serialNumber,
    clipWidthMm: pageWidthMm,
    clipHeightMm: pageHeightMm,
  });
}
