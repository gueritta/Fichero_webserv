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

function findInkBounds(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4] < 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX >= minX && maxY >= minY ? { minX, minY, maxX, maxY } : null;
}

/**
 * Crops `srcCanvas` strictly to `bounds` and resizes cleanly to `(dstW, dstH)` in pure 1-bit space.
 * Uses exact 1:1 copy when dimensions match, nearest-neighbor when expanding, and ink-preserving OR-pooling
 * when shrinking so edge rows/columns (0 and max-1) always remain flush with ink and 1px hairlines never vanish.
 */
function cropAndResampleExact(
  srcCanvas: HTMLCanvasElement,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  dstW: number,
  dstH: number
): { canvas: HTMLCanvasElement; imgData: ImageData } {
  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;
  const srcCtx = srcCanvas.getContext('2d')!;
  const out = document.createElement('canvas');
  out.width = dstW;
  out.height = dstH;
  const outCtx = out.getContext('2d')!;

  if (dstW === cropW && dstH === cropH) {
    const imgData = srcCtx.getImageData(bounds.minX, bounds.minY, cropW, cropH);
    outCtx.putImageData(imgData, 0, 0);
    return { canvas: out, imgData };
  }

  const srcData = srcCtx.getImageData(bounds.minX, bounds.minY, cropW, cropH).data;
  const imgData = outCtx.createImageData(dstW, dstH);
  const dstData = imgData.data;

  for (let dy = 0; dy < dstH; dy++) {
    const sy0 = Math.floor((dy * cropH) / dstH);
    const sy1 = cropH > dstH ? Math.max(sy0, Math.floor(((dy + 1) * cropH) / dstH) - 1) : sy0;
    for (let dx = 0; dx < dstW; dx++) {
      const sx0 = Math.floor((dx * cropW) / dstW);
      const sx1 = cropW > dstW ? Math.max(sx0, Math.floor(((dx + 1) * cropW) / dstW) - 1) : sx0;
      let hasInk = false;
      for (let sy = sy0; sy <= sy1 && !hasInk; sy++) {
        const rowOff = sy * cropW * 4;
        for (let sx = sx0; sx <= sx1; sx++) {
          if (srcData[rowOff + sx * 4] < 128) {
            hasInk = true;
            break;
          }
        }
      }
      const v = hasInk ? 0 : 255;
      const p = (dy * dstW + dx) * 4;
      dstData[p] = v;
      dstData[p + 1] = v;
      dstData[p + 2] = v;
      dstData[p + 3] = 255;
    }
  }

  outCtx.putImageData(imgData, 0, 0);
  return { canvas: out, imgData };
}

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
    /** Crop outer empty white margins to ink bounding box (used in borderless edge-to-edge mode). */
    trimMargins?: boolean;
  } = {}
): Promise<RenderResult> {
  const scaleFactor = options.scaleFactor ?? 0.5;
  const copyIndex = options.copyIndex ?? 0;
  const serialNumber = options.serialNumber ?? null;
  const isDraft = Boolean(options.isDraft);
  let effectiveRegion = options.region;
  const skipInkLayer = Boolean(options.skipInkLayer);
  const baseScale = DOTS_PER_MM * scaleFactor;
  const warnings: Record<string, string[]> = {};

  if (options.trimMargins && !effectiveRegion && !scene.nup?.enabled && scene.elements.length > 0) {
    const probeScaleFactor = 1.0;
    const probeScale = DOTS_PER_MM * probeScaleFactor;
    const probe = await renderScene(scene, {
      scaleFactor: probeScaleFactor,
      copyIndex,
      serialNumber,
      isDraft: false,
      skipInkLayer: true,
      trimMargins: false,
    });
    const pw = probe.canvas.width;
    const ph = probe.canvas.height;
    const pCtx = probe.canvas.getContext('2d');
    if (pCtx && pw > 4 && ph > 4) {
      const pData = pCtx.getImageData(0, 0, pw, ph).data;
      const bounds = findInkBounds(pData, pw, ph);
      if (bounds && (bounds.minX > 0 || bounds.maxX < pw - 1 || bounds.minY > 0 || bounds.maxY < ph - 1)) {
        const trimWMm = (bounds.maxX - bounds.minX + 1) / probeScale;
        const trimHMm = (bounds.maxY - bounds.minY + 1) / probeScale;
        if (trimWMm >= 0.25 && trimHMm >= 0.25) {
          effectiveRegion = {
            xMm: bounds.minX / probeScale,
            yMm: bounds.minY / probeScale,
            wMm: trimWMm,
            hMm: trimHMm,
          };
        }
      }
    }
  }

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
    const fitFactor = desiredWPx / Math.max(0.5, nomWMm * baseScale);
    return { effScale: baseScale * fitFactor, fitFactor, exactWPx: desiredWPx };
  };

  const renderSingleLabel = async (
    wMm: number,
    hMm: number,
    overrideScale?: { effScale: number; fitFactor: number; exactWPx?: number },
    passIndex = 0
  ): Promise<{ canvas: HTMLCanvasElement; fullImg: ImageData; histogram: number[] | undefined; fitFactor: number }> => {
    const outWMm = effectiveRegion ? effectiveRegion.wMm : wMm;
    const outHMm = effectiveRegion ? effectiveRegion.hMm : hMm;
    const { effScale, fitFactor, exactWPx } = overrideScale ?? computeEffScale(outWMm);
    const offsetX = effectiveRegion ? effectiveRegion.xMm * effScale : 0;
    const offsetY = effectiveRegion ? effectiveRegion.yMm * effScale : 0;
    const wPx = overrideScale?.exactWPx ?? exactWPx ?? Math.max(16, Math.round(outWMm * effScale));
    const hPx = Math.max(16, Math.round(outHMm * effScale));
    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, wPx, hPx);

    if (effectiveRegion) {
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

    if (effectiveRegion) {
      ctx.restore();
    }

    // Final label-level 1-bit quantization so text/markdown/shapes/barcodes/SVG match exact burn density
    const fullImg = ctx.getImageData(0, 0, wPx, hPx);
    ditherImageData(fullImg, 'threshold', scene.density, 0);
    ctx.putImageData(fullImg, 0, 0);

    if (options.trimMargins && !options.region && !overrideScale) {
      const remBounds = findInkBounds(fullImg.data, wPx, hPx);
      if (
        remBounds &&
        (remBounds.minX > 0 || remBounds.maxX < wPx - 1 || remBounds.minY > 0 || remBounds.maxY < hPx - 1)
      ) {
        const curXMm = effectiveRegion ? effectiveRegion.xMm : 0;
        const curYMm = effectiveRegion ? effectiveRegion.yMm : 0;
        const cropW = remBounds.maxX - remBounds.minX + 1;
        const cropH = remBounds.maxY - remBounds.minY + 1;
        const refinedW = cropW / effScale;
        const refinedH = cropH / effScale;
        effectiveRegion = {
          xMm: curXMm + remBounds.minX / effScale,
          yMm: curYMm + remBounds.minY / effScale,
          wMm: refinedW,
          hMm: refinedH,
        };
        // Pass 2: crisp vector re-render inside the exact quantized ink bounds
        if (passIndex === 0 && refinedW >= 0.25 && refinedH >= 0.25) {
          return renderSingleLabel(wMm, hMm, undefined, 1);
        }
        // Final sub-pixel rounding crop: lock exact target width (e.g. 1648 dots) and guarantee 0 edge padding
        const lockTargetW = Boolean(options.targetWidthDots && options.targetWidthDots > 0) ||
          Boolean(options.maxWidthDots && options.maxWidthDots > 0 && cropW > wPx);
        const dstW = lockTargetW ? wPx : cropW;
        const dstH = remBounds.minX === 0 && remBounds.maxX === wPx - 1 && dstW === cropW
          ? cropH
          : Math.max(1, Math.round(cropH * (dstW / Math.max(1, cropW))));
        const cropped = cropAndResampleExact(canvas, remBounds, dstW, dstH);
        const newFitFactor = dstW / Math.max(0.5, refinedW * baseScale);
        return { canvas: cropped.canvas, fullImg: cropped.imgData, histogram, fitFactor: newFitFactor };
      }
    }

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
    let sheetCanvas = document.createElement('canvas');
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

    if (options.trimMargins && !options.region) {
      const sheetData = sCtx.getImageData(0, 0, sheetCanvas.width, sheetCanvas.height);
      const sBounds = findInkBounds(sheetData.data, sheetCanvas.width, sheetCanvas.height);
      if (
        sBounds &&
        (sBounds.minX > 0 ||
          sBounds.maxX < sheetCanvas.width - 1 ||
          sBounds.minY > 0 ||
          sBounds.maxY < sheetCanvas.height - 1)
      ) {
        const cropW = sBounds.maxX - sBounds.minX + 1;
        const cropH = sBounds.maxY - sBounds.minY + 1;
        const lockTargetW = Boolean(options.targetWidthDots && options.targetWidthDots > 0) ||
          Boolean(options.maxWidthDots && options.maxWidthDots > 0 && cropW > sheetCanvas.width);
        const dstW = lockTargetW ? sheetCanvas.width : cropW;
        const dstH =
          sBounds.minX === 0 && sBounds.maxX === sheetCanvas.width - 1 && dstW === cropW
            ? cropH
            : Math.max(1, Math.round(cropH * (dstW / Math.max(1, cropW))));
        sheetCanvas = cropAndResampleExact(sheetCanvas, sBounds, dstW, dstH).canvas;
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
      widthDots: Math.round(sheetCanvas.width / Math.max(0.01, scaleFactor)),
      heightDots: Math.round(sheetCanvas.height / Math.max(0.01, scaleFactor)),
      isContactSheet: false,
      histogram,
      warnings,
    };
  }

  const { canvas, fullImg, histogram } = await renderSingleLabel(scene.label.w, scene.label.h);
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
    widthDots: Math.round(canvas.width / Math.max(0.01, scaleFactor)),
    heightDots: Math.round(canvas.height / Math.max(0.01, scaleFactor)),
    isContactSheet: false,
    histogram,
    warnings,
    trimmedRegionMm: effectiveRegion,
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
