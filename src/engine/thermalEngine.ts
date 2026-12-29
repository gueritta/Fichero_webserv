import {
  BarcodeElement,
  CounterElement,
  DOTS_PER_MM,
  LabelScene,
  MarkdownElement,
  MAX_WIDTH_MM,
  RenderResult,
  RulerElement,
  ShapeElement,
  SvgElement,
  TextElement,
} from '../types/studio';
import { MAX_LABEL_HEIGHT_MM } from '../constants/studioConfig';
import {
  computeDecoMetrics,
  renderElementDecorations,
  renderMarkdownElementToCanvas,
  type ObstacleRectPx,
} from './markdownCanvas';
import { renderBarcodeCanvas } from './thermal/barcodeRenderer';
import { getEffectiveCutoutPolygon } from './thermal/cutoutGeometry';
import { buildInkLayerFromImageData, buildInkLayerFromMono, ditherImageData } from './thermal/dithering';
import { canvasToBlob, encodeGsV0, makeThumbnailDataUrl } from './thermal/exportHelpers';
import { clearImageCacheFor, loadImage } from './thermal/imageCache';
import {
  computeDivideLayout,
  drawMissingAssetPlaceholder,
  processImageElementToCanvas,
  renderDivideTiles,
} from './thermal/imageRenderer';
import { drawShape } from './thermal/shapeRenderer';
import { drawRuler } from './thermal/rulerRenderer';
import { renderSvgElementToCanvas } from './thermal/svgRenderer';
import { drawStyledText, resolveCounterText } from './thermal/textAndCounter';

export {
  loadImage,
  clearImageCacheFor,
  resolveCounterText,
  processImageElementToCanvas,
  renderSvgElementToCanvas,
  computeDivideLayout,
  renderDivideTiles,
  makeThumbnailDataUrl,
  encodeGsV0,
  canvasToBlob,
};

/**
 * Single authoritative label rasterizer for Text, Counter, Barcode/QR, Shape, Image, Markdown, and Vector SVG.
 * Renders at exact effScale = DOTS_PER_MM * scaleFactor (never upscales vector/text/SVG).
 */
export async function renderScene(
  scene: LabelScene,
  options: {
    scaleFactor?: number;
    copyIndex?: number;
    serialNumber?: string | null;
    selectedImageId?: string | null;
    isDraft?: boolean;
    /** Optional sub-region in scene mm coordinates for zero-downsampling strip rendering. */
    region?: { xMm: number; yMm: number; wMm: number; hMm: number };
    /** Skip building the transparent #ink preview overlay canvas to halve RAM during high-DPI export. */
    skipInkLayer?: boolean;
    /** Force output pixel width (e.g. 1648 dots for borderless full-width) via uniform scale. */
    targetWidthDots?: number;
    /** Hard upper cap on output pixel width (uniformly shrinks if nominal width exceeds cap). */
    maxWidthDots?: number;
  } = {}
): Promise<RenderResult> {
  const scaleFactor = options.scaleFactor ?? 0.5;
  const copyIndex = options.copyIndex ?? 0;
  const serialNumber = options.serialNumber ?? null;
  const isDraft = Boolean(options.isDraft);
  const region = options.region;
  const skipInkLayer = Boolean(options.skipInkLayer);
  const baseScale = DOTS_PER_MM * scaleFactor;
  const warnings: Record<string, string[]> = {};

  const computeEffScale = (nomWMm: number): { effScale: number; fitFactor: number; exactWPx: number } => {
    const rawWPx = Math.max(16, Math.round(nomWMm * baseScale));
    let desiredWPx = options.targetWidthDots && options.targetWidthDots > 0
      ? Math.max(16, Math.round(options.targetWidthDots))
      : rawWPx;
    if (options.maxWidthDots && options.maxWidthDots > 0) {
      desiredWPx = Math.min(desiredWPx, Math.max(16, Math.round(options.maxWidthDots)));
    }
    if (desiredWPx === rawWPx) {
      return { effScale: baseScale, fitFactor: 1, exactWPx: rawWPx };
    }
    const fitFactor = desiredWPx / Math.max(1, nomWMm * baseScale);
    return { effScale: baseScale * fitFactor, fitFactor, exactWPx: desiredWPx };
  };

  const renderSingleLabel = async (
    wMm: number,
    hMm: number,
    overrideScale?: { effScale: number; fitFactor: number; exactWPx?: number }
  ) => {
    const outWMm = region ? region.wMm : wMm;
    const outHMm = region ? region.hMm : hMm;
    const { effScale, fitFactor, exactWPx } = overrideScale ?? computeEffScale(outWMm);
    const offsetX = region ? region.xMm * effScale : 0;
    const offsetY = region ? region.yMm * effScale : 0;
    const wPx = overrideScale?.exactWPx ?? exactWPx ?? Math.max(16, Math.round(outWMm * effScale));
    const hPx = Math.max(16, Math.round(outHMm * effScale));
    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, wPx, hPx);

    if (region) {
      ctx.save();
      ctx.translate(-offsetX, -offsetY);
    }

    let histogram: number[] | undefined;

    for (const el of scene.elements) {
      if (el.visible === false) continue;

      ctx.save();
      ctx.globalAlpha = typeof el.opacity === 'number' ? Math.max(0.05, Math.min(1, el.opacity)) : 1;

      const ex = (el.x || 0) * effScale;
      const ey = (el.y || 0) * effScale;
      const ew = Math.max(1, (el.w ?? 42) * effScale);
      const eh = Math.max(1, (el.h ?? 6) * effScale);
      const angle = ((el.angle || 0) * Math.PI) / 180;

      if (el.type === 'image') {
        try {
          const { canvas: imgCanvas, histogram: hist } = await processImageElementToCanvas(
            el,
            ew,
            eh,
            scene.dither,
            scene.density
          );
          if (options.selectedImageId === el.id) histogram = hist;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(imgCanvas, ex, ey, ew, eh);
        } catch {
          drawMissingAssetPlaceholder(ctx, ex, ey, ew, eh, el.asset?.missing ? 'MISSING IMG' : 'IMAGE ERR', effScale);
        }
        ctx.restore();
        continue;
      }

      if (angle !== 0) {
        const cx = ex + ew / 2;
        const cy = ey + (el.type === 'text' || el.type === 'counter' ? (((el.h || el.size || 6)) * effScale) / 2 : eh / 2);
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.translate(-cx + ex, -cy + ey);
      } else {
        ctx.translate(ex, ey);
      }

      // Render shared Box & Rule Decoration if enabled on this element
      const elDeco = el.type !== 'markdown' ? el.decoration : undefined;
      const hasActiveDeco = Boolean(
        elDeco &&
          (elDeco.invert ||
            elDeco.background.enabled ||
            elDeco.border.enabled ||
            elDeco.barLeft.enabled ||
            elDeco.barRight.enabled ||
            elDeco.barBefore.enabled ||
            elDeco.barAfter.enabled)
      );
      if (elDeco && hasActiveDeco) {
        const dm = computeDecoMetrics(elDeco, effScale);
        const decoBoxH =
          el.type === 'text' || el.type === 'counter'
            ? Math.max(eh, (el.size || 4) * effScale * 1.4 + dm.insetTop + dm.insetBottom)
            : eh;
        renderElementDecorations(ctx, 0, 0, ew, decoBoxH, elDeco, dm, false, ew - dm.insetLeft - dm.insetRight);
        ctx.translate(dm.insetLeft, dm.insetTop);
        const innerW = Math.max(8, ew - dm.insetLeft - dm.insetRight);
        const innerH = Math.max(8, decoBoxH - dm.insetTop - dm.insetBottom);
        if (el.type === 'text') {
          const t = el as TextElement;
          const res = drawStyledText(ctx, t.text, innerW, {
            fontSizePx: (t.size || 4) * effScale,
            fontFamily: t.fontRef?.family || t.font || 'Plus Jakarta Sans',
            weight: t.weight ?? (t.bold ? 700 : 400),
            italic: t.italic,
            align: t.align || 'left',
            vAlign: t.vAlign || 'top',
            lineHeight: t.lineHeight || 1.2,
            trackingPx: (t.tracking || 0) * effScale,
            wrap: t.wrap !== false,
            shrinkToFit: Boolean(t.shrinkToFit),
            paddingPx: 0,
            border: false,
            borderWidthPx: 0,
            borderRadiusPx: 0,
            invert: elDeco.invert ? true : Boolean(t.invert),
            skipBg: true,
            boxHPx: innerH,
          });
          if (res.warnings.length > 0) warnings[t.id] = res.warnings;
          ctx.restore();
          continue;
        } else if (el.type === 'counter') {
          const c = el as CounterElement;
          const stamped = resolveCounterText(c, copyIndex, serialNumber);
          const res = drawStyledText(ctx, stamped, innerW, {
            fontSizePx: (c.size || 3) * effScale,
            fontFamily: c.fontRef?.family || c.font || 'IBM Plex Mono',
            weight: c.weight ?? (c.bold ? 700 : 400),
            italic: c.italic,
            align: c.align || 'center',
            vAlign: c.vAlign || 'top',
            lineHeight: c.lineHeight || 1.2,
            trackingPx: (c.tracking || 0) * effScale,
            wrap: c.wrap !== false,
            shrinkToFit: Boolean(c.shrinkToFit),
            paddingPx: 0,
            border: false,
            borderWidthPx: 0,
            borderRadiusPx: 0,
            invert: elDeco.invert ? true : Boolean(c.invert),
            skipBg: true,
            boxHPx: innerH,
          });
          if (res.warnings.length > 0) warnings[c.id] = res.warnings;
          ctx.restore();
          continue;
        } else if (el.type === 'shape') {
          drawShape(ctx, { ...(el as ShapeElement), w: innerW / effScale, h: innerH / effScale }, effScale);
          ctx.restore();
          continue;
        } else if (el.type === 'barcode') {
          const bc = await renderBarcodeCanvas(el as BarcodeElement, innerW, innerH);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(bc, 0, 0, innerW, innerH);
          ctx.restore();
          continue;
        } else if (el.type === 'svg') {
          try {
            const svgCanvas = await renderSvgElementToCanvas(el as SvgElement, innerW, innerH, scene.dither, scene.density);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(svgCanvas, 0, 0, innerW, innerH);
          } catch {
            drawMissingAssetPlaceholder(ctx, 0, 0, innerW, innerH, 'SVG ERR', effScale);
          }
          ctx.restore();
          continue;
        } else if (el.type === 'ruler') {
          drawRuler(ctx, { ...(el as RulerElement), w: innerW / effScale, h: innerH / effScale, invert: elDeco.invert ? true : Boolean(el.invert) }, effScale);
          ctx.restore();
          continue;
        }
      }

      if (el.type === 'text') {
        const t = el as TextElement;
        const padPx = (t.padding ?? (t.border || t.invert ? Math.max(0.6, t.size * 0.16) : 0)) * effScale;
        const res = drawStyledText(ctx, t.text, ew, {
          fontSizePx: (t.size || 4) * effScale,
          fontFamily: t.fontRef?.family || t.font || 'Plus Jakarta Sans',
          weight: t.weight ?? (t.bold ? 700 : 400),
          italic: t.italic,
          align: t.align || 'left',
          vAlign: t.vAlign || 'top',
          lineHeight: t.lineHeight || 1.2,
          trackingPx: (t.tracking || 0) * effScale,
          wrap: t.wrap !== false,
          shrinkToFit: Boolean(t.shrinkToFit),
          paddingPx: padPx,
          border: t.border,
          borderWidthPx: (t.borderWidth || 0.25) * effScale,
          borderRadiusPx: (t.borderRadius || 0) * effScale,
          invert: t.invert,
          boxHPx: t.h ? t.h * effScale : undefined,
        });
        if (res.warnings.length > 0) warnings[t.id] = res.warnings;
      } else if (el.type === 'counter') {
        const c = el as CounterElement;
        const stamped = resolveCounterText(c, copyIndex, serialNumber);
        const padPx = (c.padding ?? (c.border || c.invert ? Math.max(0.6, c.size * 0.16) : 0)) * effScale;
        const res = drawStyledText(ctx, stamped, ew, {
          fontSizePx: (c.size || 3) * effScale,
          fontFamily: c.fontRef?.family || c.font || 'IBM Plex Mono',
          weight: c.weight ?? (c.bold ? 700 : 400),
          italic: c.italic,
          align: c.align || 'center',
          vAlign: c.vAlign || 'top',
          lineHeight: c.lineHeight || 1.2,
          trackingPx: (c.tracking || 0) * effScale,
          wrap: c.wrap !== false,
          shrinkToFit: Boolean(c.shrinkToFit),
          paddingPx: padPx,
          border: c.border,
          borderWidthPx: (c.borderWidth || 0.25) * effScale,
          borderRadiusPx: (c.borderRadius || 0) * effScale,
          invert: c.invert,
          boxHPx: c.h ? c.h * effScale : undefined,
        });
        if (res.warnings.length > 0) warnings[c.id] = res.warnings;
      } else if (el.type === 'shape') {
        drawShape(ctx, el as ShapeElement, effScale);
      } else if (el.type === 'barcode') {
        const bEl = el as BarcodeElement;
        const bWarnings: string[] = [];
        if (bEl.x < 1.5 || bEl.x + bEl.w > scene.label.w - 1.5) {
          bWarnings.push('Quiet zone below 1.5 mm at label edge — scanners may fail.');
        }
        if (bEl.format === 'qr' && Math.min(bEl.w, bEl.h || bEl.w) < 12) {
          bWarnings.push('QR code under 12 mm may lose scan reliability.');
        } else if (bEl.format !== 'qr' && bEl.w < 18) {
          bWarnings.push('Narrow 1D barcode (< 18 mm) may fail optical scans.');
        }
        if (bEl.invert) {
          bWarnings.push('Inverted barcode polarity — verify scanner supports light-on-dark.');
        }
        if (bWarnings.length > 0) warnings[bEl.id] = bWarnings;
        const bc = await renderBarcodeCanvas(bEl, ew, eh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bc, 0, 0, ew, eh);
      } else if (el.type === 'markdown') {
        const mdEl = el as MarkdownElement;
        const dyn = mdEl.styles?.container?.dynamic;
        const shouldReflow = Boolean(
          dyn && dyn.mode !== 'off' && (dyn.timing === 'live' || !isDraft)
        );
        let obstacles: ObstacleRectPx[] = [];
        if (shouldReflow && dyn) {
          const pxFactor = Math.max(0.18, effScale / 5.2);
          const pad = Math.max(0, (dyn.clearancePx ?? 8) * pxFactor * 0.4);
          for (const sib of scene.elements) {
            if (sib.id === mdEl.id || sib.visible === false) continue;
            const sx = (sib.x || 0) * effScale;
            const sy = (sib.y || 0) * effScale;
            const sw = Math.max(1, (sib.w ?? 20) * effScale);
            const sh = Math.max(
              1,
              ((sib.type === 'text' || sib.type === 'counter' ? (sib.h || sib.size || 6) : (sib.h ?? 6)) * effScale)
            );
            const sAngle = ((sib.angle || 0) * Math.PI) / 180;
            let ox = sx;
            let oy = sy;
            let ow = sw;
            let oh = sh;
            if (Math.abs(sAngle) > 0.001) {
              const cos = Math.abs(Math.cos(sAngle));
              const sin = Math.abs(Math.sin(sAngle));
              ow = sw * cos + sh * sin;
              oh = sw * sin + sh * cos;
              ox = sx + sw / 2 - ow / 2;
              oy = sy + sh / 2 - oh / 2;
            }
            const lx = ox - ex - pad;
            const ly = oy - ey - pad;
            const lw = ow + pad * 2;
            const lh = oh + pad * 2;
            if (lx < ew && lx + lw > 0 && ly < eh && ly + lh > 0) {
              // When a sibling image has a 'keep' cutout (e.g. trapezoid, triangle, diamond, circle),
              // pass its exact polygon vertices in MD-local px space so text flows right along the cutout edge.
              if (
                sib.type === 'image' &&
                sib.cutout &&
                sib.cutout.shape !== 'none' &&
                (sib.cutout.mode || 'keep') === 'keep'
              ) {
                const normPoly = getEffectiveCutoutPolygon(sib.cutout);
                if (normPoly && normPoly.length >= 3) {
                  const localPoly = normPoly.map((pt) => ({
                    x: sx + pt.x * sw - ex,
                    y: sy + pt.y * sh - ey,
                  }));
                  obstacles.push({ x: lx, y: ly, w: lw, h: lh, polygon: localPoly, padPx: pad });
                  continue;
                }
              }
              obstacles.push({ x: lx, y: ly, w: lw, h: lh });
            }
          }
        }
        const mdCanvas = renderMarkdownElementToCanvas(mdEl, ew, eh, effScale, obstacles);
        ctx.drawImage(mdCanvas, 0, 0, ew, eh);
      } else if (el.type === 'svg') {
        try {
          const svgCanvas = await renderSvgElementToCanvas(el as SvgElement, ew, eh, scene.dither, scene.density);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(svgCanvas, 0, 0, ew, eh);
        } catch {
          drawMissingAssetPlaceholder(ctx, 0, 0, ew, eh, 'SVG ERR', effScale);
        }
      } else if (el.type === 'ruler') {
        drawRuler(ctx, el as RulerElement, effScale);
      }

      ctx.restore();
    }

    if (region) {
      ctx.restore();
    }

    // Final label-level 1-bit quantization so text/markdown/shapes/barcodes/SVG match exact burn density
    const fullImg = ctx.getImageData(0, 0, wPx, hPx);
    ditherImageData(fullImg, 'threshold', scene.density, 0);
    ctx.putImageData(fullImg, 0, 0);

    return { canvas, fullImg, histogram, fitFactor };
  };

  if (scene.nup?.enabled) {
    const nup = scene.nup;
    const cols = Math.max(1, Math.min(6, Math.round(nup.cols || 1)));
    const rows = Math.max(1, Math.min(10, Math.round(nup.rows || 1)));
    const tileW = Math.max(8, Math.min(MAX_WIDTH_MM, nup.tileW || 16));
    const tileH = Math.max(8, Math.min(MAX_LABEL_HEIGHT_MM, nup.tileH || 25));
    const gutter = Math.max(0, Math.min(10, nup.gutterMm || 2));

    const sheetWmm = Math.min(MAX_WIDTH_MM, cols * tileW + (cols - 1) * gutter);
    const sheetHmm = Math.min(MAX_LABEL_HEIGHT_MM, rows * tileH + (rows - 1) * gutter);
    const sheetScaleInfo = computeEffScale(sheetWmm);
    const sheetEffScale = sheetScaleInfo.effScale;

    const { canvas: tileCanvas, histogram } = await renderSingleLabel(scene.label.w, scene.label.h, {
      effScale: sheetEffScale,
      fitFactor: sheetScaleInfo.fitFactor,
    });
    const sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = sheetScaleInfo.exactWPx;
    sheetCanvas.height = Math.max(16, Math.round(sheetHmm * sheetEffScale));
    const sCtx = sheetCanvas.getContext('2d')!;
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

    const twPx = Math.round(tileW * sheetEffScale);
    const thPx = Math.round(tileH * sheetEffScale);
    const gPx = Math.round(gutter * sheetEffScale);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = c * (twPx + gPx);
        const dy = r * (thPx + gPx);
        if (dx + twPx > sheetCanvas.width + 2) continue;
        sCtx.imageSmoothingEnabled = false;
        sCtx.drawImage(tileCanvas, dx, dy, twPx, thPx);

        if (nup.cutLines) {
          sCtx.strokeStyle = '#000000';
          sCtx.lineWidth = Math.max(1, Math.round(0.15 * sheetEffScale));
          sCtx.setLineDash([Math.max(4, Math.round(1.2 * sheetEffScale)), Math.max(4, Math.round(1.2 * sheetEffScale))]);
          sCtx.strokeRect(dx, dy, twPx, thPx);
          sCtx.setLineDash([]);
        }
      }
    }

    const emptyInk = () => {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      return c;
    };

    return {
      canvas: sheetCanvas,
      inkCanvas: skipInkLayer ? emptyInk() : buildInkLayerFromMono(sheetCanvas),
      widthDots: Math.round(sheetWmm * DOTS_PER_MM * sheetScaleInfo.fitFactor),
      heightDots: Math.round(sheetHmm * DOTS_PER_MM * sheetScaleInfo.fitFactor),
      isContactSheet: false,
      histogram,
      warnings,
    };
  }

  const { canvas, fullImg, histogram, fitFactor } = await renderSingleLabel(scene.label.w, scene.label.h);
  const inkCanvas = skipInkLayer
    ? (() => {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        return c;
      })()
    : buildInkLayerFromImageData(fullImg);
  return {
    canvas,
    inkCanvas,
    widthDots: Math.round((region ? region.wMm : scene.label.w) * DOTS_PER_MM * fitFactor),
    heightDots: Math.round((region ? region.hMm : scene.label.h) * DOTS_PER_MM * fitFactor),
    isContactSheet: false,
    histogram,
    warnings,
  };
}

export async function computeTrimmedHeightMm(scene: LabelScene): Promise<number> {
  const res = await renderScene({ ...scene, nup: { ...scene.nup, enabled: false } }, { scaleFactor: 0.25 });
  const ctx = res.canvas.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, res.canvas.width, res.canvas.height);
  let maxY = 0;
  for (let y = height - 1; y >= 0; y--) {
    let found = false;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4] < 128) {
        maxY = y;
        found = true;
        break;
      }
    }
    if (found) break;
  }
  const padMm = 2.5;
  const hMm = maxY / (DOTS_PER_MM * 0.25) + padMm;
  return Math.max(10, Math.min(200, Math.round(hMm * 10) / 10));
}
