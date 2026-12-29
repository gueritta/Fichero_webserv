import type { DitherMode, SvgElement } from '../../types/studio';
import { applySvgRenderOverrides } from '../../utils/svgSanitizer';
import { ditherImageData } from './dithering';
import { loadImage } from './imageCache';

/**
 * Rasterizes a sanitized SvgElement directly at exact target dot dimensions (never upscaled).
 */
export async function renderSvgElementToCanvas(
  el: SvgElement,
  targetW: number,
  targetH: number,
  labelDither: DitherMode,
  density: number
): Promise<HTMLCanvasElement> {
  const tw = Math.max(8, Math.round(targetW));
  const th = Math.max(8, Math.round(targetH));
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = el.invert ? '#000000' : '#ffffff';
  ctx.fillRect(0, 0, tw, th);

  // If rasterize-to-image lock is enabled with a snapshot, draw locked bitmap
  if (el.rasterizeLock && el.rasterDataUrl) {
    const lockedImg = await loadImage(el.rasterDataUrl);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lockedImg, 0, 0, tw, th);
    return canvas;
  }

  const overridden = applySvgRenderOverrides(el.markup, {
    targetWmm: el.w,
    targetHmm: el.h || 20,
    viewBox: el.viewBox,
    preserveAspectRatio: el.preserveAspectRatio !== false,
    strokeWidthMm: el.strokeWidthMm,
    colorMode: el.colorMode || 'auto',
    invert: el.invert,
  });

  const blob = new Blob([overridden], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = (e) => reject(e);
      im.src = blobUrl;
    });
    ctx.drawImage(img, 0, 0, tw, th);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }

  const effDither: DitherMode = el.dither && el.dither !== 'inherit' ? el.dither : labelDither;
  const imgData = ctx.getImageData(0, 0, tw, th);
  ditherImageData(imgData, effDither, density, 0, false, effDither === 'threshold' ? el.threshold : undefined);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
