import {
  DitherMode,
  DOTS_PER_MM,
  ImageDivideConfig,
  ImageElement,
  MAX_WIDTH_DOTS,
  MAX_WIDTH_MM,
  RenderedTile,
} from '../../types/studio';
import { buildCurveLut } from '../curveMath';
import { traceCutoutPath } from './cutoutGeometry';
import { applyDitherToLuma, applySharpen } from './dithering';
import { getPrepCache, hashStringFast, loadImage, setPrepCache } from './imageCache';

/**
 * High-quality multi-step progressive downsampler.
 * Stepping down by <= 2x per pass avoids aliasing/shimmer on photos and fine line art.
 */
export function drawImageHighQuality(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scaleX = sw / Math.max(1, dw);
  const scaleY = sh / Math.max(1, dh);
  if (scaleX <= 2.2 && scaleY <= 2.2) {
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  let curW = Math.max(1, Math.round(sw));
  let curH = Math.max(1, Math.round(sh));
  let tmp = document.createElement('canvas');
  let nextW = Math.max(Math.round(dw), Math.ceil(curW / 2));
  let nextH = Math.max(Math.round(dh), Math.ceil(curH / 2));
  tmp.width = nextW;
  tmp.height = nextH;
  const t0 = tmp.getContext('2d')!;
  t0.fillStyle = '#ffffff';
  t0.fillRect(0, 0, nextW, nextH);
  t0.imageSmoothingEnabled = true;
  t0.imageSmoothingQuality = 'high';
  t0.drawImage(source, sx, sy, sw, sh, 0, 0, nextW, nextH);
  curW = nextW;
  curH = nextH;

  while (curW > dw * 2.2 || curH > dh * 2.2) {
    nextW = Math.max(Math.round(dw), Math.ceil(curW / 2));
    nextH = Math.max(Math.round(dh), Math.ceil(curH / 2));
    if (nextW === curW && nextH === curH) break;
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sc = step.getContext('2d')!;
    sc.fillStyle = '#ffffff';
    sc.fillRect(0, 0, nextW, nextH);
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(tmp, 0, 0, curW, curH, 0, 0, nextW, nextH);
    tmp = step;
    curW = nextW;
    curH = nextH;
  }

  ctx.drawImage(tmp, 0, 0, curW, curH, dx, dy, dw, dh);
}

/**
 * Draw a non-destructive placeholder box on canvas when a server asset is missing.
 */
export function drawMissingAssetPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  effScale: number
) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1.5, effScale * 0.25);
  ctx.setLineDash([Math.max(4, effScale * 0.8), Math.max(3, effScale * 0.6)]);
  ctx.strokeRect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2));
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(x + w - 2, y + h - 2);
  ctx.moveTo(x + w - 2, y + 2);
  ctx.lineTo(x + 2, y + h - 2);
  ctx.lineWidth = Math.max(1, effScale * 0.12);
  ctx.stroke();

  const fontSize = Math.max(8, Math.min(18, Math.min(w, h) * 0.18));
  ctx.fillStyle = '#ffffff';
  const tw = Math.min(w - 6, label.length * fontSize * 0.62 + 8);
  ctx.fillRect(x + (w - tw) / 2, y + h / 2 - fontSize * 0.7, tw, fontSize * 1.4);
  ctx.fillStyle = '#000000';
  ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2, Math.max(8, w - 8));
  ctx.restore();
}

export async function processImageElementToCanvas(
  el: ImageElement,
  targetW: number,
  targetH: number,
  labelDither: DitherMode,
  density: number
): Promise<{ canvas: HTMLCanvasElement; histogram: number[] }> {
  const sourceUrl = el.src || (el.asset?.path ? `/api/${el.asset.path}` : '');
  if (!sourceUrl) throw new Error('Missing image source');

  const tw = Math.max(1, Math.round(targetW));
  const th = Math.max(1, Math.round(targetH));
  const normAngle = (((el.angle || 0) % 360) + 360) % 360;
  const fitMode = el.image.fit || 'contain';
  const cropKey = el.crop ? `${Math.round(el.crop.x)},${Math.round(el.crop.y)},${Math.round(el.crop.w)},${Math.round(el.crop.h)}` : 'full';
  const maskKey = el.mask ? hashStringFast(el.mask) : 'nomask';
  const prepKey = `${sourceUrl}|${cropKey}|${maskKey}|${normAngle.toFixed(2)}|${fitMode}|${tw}x${th}`;

  let prepared = getPrepCache(prepKey);
  if (!prepared) {
    const img = await loadImage(sourceUrl);
    const natW = img.naturalWidth || el.naturalW || 1;
    const natH = img.naturalHeight || el.naturalH || 1;
    const cx = el.crop ? Math.max(0, Math.min(natW - 1, Math.round(el.crop.x))) : 0;
    const cy = el.crop ? Math.max(0, Math.min(natH - 1, Math.round(el.crop.y))) : 0;
    const cw = el.crop ? Math.max(1, Math.min(natW - cx, Math.round(el.crop.w))) : natW;
    const ch = el.crop ? Math.max(1, Math.min(natH - cy, Math.round(el.crop.h))) : natH;

    // Cap working resolution to 2x target edge so huge 12MP photos don't stall masking/rotation/histogram
    const maxWorkEdge = Math.max(tw, th, 256) * 2;
    const workScale = Math.min(1, maxWorkEdge / Math.max(cw, ch));
    const ww = Math.max(1, Math.round(cw * workScale));
    const wh = Math.max(1, Math.round(ch * workScale));

    const work = document.createElement('canvas');
    work.width = ww;
    work.height = wh;
    const wCtx = work.getContext('2d')!;
    wCtx.fillStyle = '#ffffff';
    wCtx.fillRect(0, 0, ww, wh);
    drawImageHighQuality(wCtx, img, cx, cy, cw, ch, 0, 0, ww, wh);

    if (el.mask) {
      try {
        const maskImg = await loadImage(el.mask);
        const maskNatW = maskImg.naturalWidth || natW;
        const maskNatH = maskImg.naturalHeight || natH;
        const mSx = (cx / natW) * maskNatW;
        const mSy = (cy / natH) * maskNatH;
        const mSw = (cw / natW) * maskNatW;
        const mSh = (ch / natH) * maskNatH;
        const mCanvas = document.createElement('canvas');
        mCanvas.width = ww;
        mCanvas.height = wh;
        const mCtx = mCanvas.getContext('2d')!;
        mCtx.imageSmoothingEnabled = true;
        mCtx.drawImage(maskImg, mSx, mSy, mSw, mSh, 0, 0, ww, wh);
        const mData = mCtx.getImageData(0, 0, ww, wh).data;
        const wImg = wCtx.getImageData(0, 0, ww, wh);
        const wd = wImg.data;
        for (let i = 0; i < mData.length; i += 4) {
          const ma = mData[i + 3];
          if (ma > 20) {
            const strength = ma / 255;
            const inv = 1 - strength;
            const white = 255 * strength;
            wd[i] = Math.round(wd[i] * inv + white);
            wd[i + 1] = Math.round(wd[i + 1] * inv + white);
            wd[i + 2] = Math.round(wd[i + 2] * inv + white);
          }
        }
        wCtx.putImageData(wImg, 0, 0);
      } catch {
        // ignore invalid mask
      }
    }

    // Fast strided histogram (max ~65k samples — visually identical, vastly faster)
    const rawImgData = wCtx.getImageData(0, 0, ww, wh);
    const histogram = new Array<number>(256).fill(0);
    const rd = rawImgData.data;
    const totalPixels = ww * wh;
    const stride = Math.max(1, Math.floor(totalPixels / 65536)) * 4;
    for (let i = 0; i < rd.length; i += stride) {
      const l = (rd[i] * 77 + rd[i + 1] * 150 + rd[i + 2] * 29) >> 8;
      histogram[l]++;
    }

    let rotCanvas = work;
    if (normAngle !== 0) {
      const rad = (normAngle * Math.PI) / 180;
      const isRight = Math.abs(normAngle - 90) < 0.01 || Math.abs(normAngle - 270) < 0.01;
      const isHalf = Math.abs(normAngle - 180) < 0.01;
      let rw = ww;
      let rh = wh;
      if (isRight) {
        rw = wh;
        rh = ww;
      } else if (!isHalf) {
        rw = Math.ceil(Math.abs(ww * Math.cos(rad)) + Math.abs(wh * Math.sin(rad)));
        rh = Math.ceil(Math.abs(ww * Math.sin(rad)) + Math.abs(wh * Math.cos(rad)));
      }
      rotCanvas = document.createElement('canvas');
      rotCanvas.width = rw;
      rotCanvas.height = rh;
      const rCtx = rotCanvas.getContext('2d')!;
      rCtx.fillStyle = '#ffffff';
      rCtx.fillRect(0, 0, rw, rh);
      rCtx.imageSmoothingEnabled = !isRight && !isHalf;
      rCtx.imageSmoothingQuality = 'high';
      rCtx.translate(rw / 2, rh / 2);
      rCtx.rotate(rad);
      rCtx.drawImage(work, -ww / 2, -wh / 2);
    }

    const fitted = document.createElement('canvas');
    fitted.width = tw;
    fitted.height = th;
    const fCtx = fitted.getContext('2d')!;
    fCtx.fillStyle = '#ffffff';
    fCtx.fillRect(0, 0, tw, th);

    const srcRatio = rotCanvas.width / rotCanvas.height;
    const dstRatio = tw / th;
    let dx = 0, dy = 0, dw = tw, dh = th;
    if (fitMode === 'contain') {
      if (srcRatio > dstRatio) {
        dw = tw;
        dh = Math.round(tw / srcRatio);
        dy = Math.round((th - dh) / 2);
      } else {
        dh = th;
        dw = Math.round(th * srcRatio);
        dx = Math.round((tw - dw) / 2);
      }
    } else if (fitMode === 'cover') {
      if (srcRatio > dstRatio) {
        dh = th;
        dw = Math.round(th * srcRatio);
        dx = Math.round((tw - dw) / 2);
      } else {
        dw = tw;
        dh = Math.round(tw / srcRatio);
        dy = Math.round((th - dh) / 2);
      }
    }
    drawImageHighQuality(fCtx, rotCanvas, 0, 0, rotCanvas.width, rotCanvas.height, dx, dy, dw, dh);

    const fImg = fCtx.getImageData(0, 0, tw, th);
    const fd = fImg.data;
    const n = tw * th;
    const baseLuma = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      baseLuma[i] = (fd[p] * 77 + fd[p + 1] * 150 + fd[p + 2] * 29) >> 8;
    }

    prepared = { baseLuma, histogram, width: tw, height: th, sourceUrl };
    setPrepCache(prepKey, prepared);
  }

  // Single-pass tone curve -> filter -> sharpen -> optional overlay -> dither -> invert
  const n = tw * th;
  const lut = buildCurveLut(el.image.curve);
  const preset = el.image.filter || 'none';
  const baseLuma = prepared.baseLuma;
  let luma: Float32Array<ArrayBuffer> = new Float32Array(n);

  if (preset === 'bw') {
    for (let i = 0; i < n; i++) luma[i] = lut[baseLuma[i]] < 128 ? 0 : 255;
  } else if (preset === 'posterize') {
    for (let i = 0; i < n; i++) luma[i] = Math.round((lut[baseLuma[i]] / 255) * 3) * 85;
  } else {
    for (let i = 0; i < n; i++) luma[i] = lut[baseLuma[i]];
  }

  if (preset === 'sharpen') {
    luma = applySharpen(luma, tw, th);
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = tw;
  outCanvas.height = th;
  const outCtx = outCanvas.getContext('2d')!;

  if (el.image.textOverlay?.enabled && el.image.textOverlay.text.trim()) {
    const ov = el.image.textOverlay;
    const ovCanvas = document.createElement('canvas');
    ovCanvas.width = tw;
    ovCanvas.height = th;
    const oCtx = ovCanvas.getContext('2d')!;
    const fontPx = Math.max(10, Math.round(ov.sizeMm * (tw / Math.max(1, el.w))));
    oCtx.font = `700 ${fontPx}px "Plus Jakarta Sans", Helvetica, sans-serif`;
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    const ty = Math.round((Math.max(0, Math.min(100, ov.yPct)) / 100) * th);
    if (ov.bgBox) {
      const m = oCtx.measureText(ov.text);
      const padX = Math.round(fontPx * 0.45);
      const padY = Math.round(fontPx * 0.25);
      oCtx.fillStyle = ov.color === 'white' ? '#000000' : '#ffffff';
      oCtx.fillRect(tw / 2 - m.width / 2 - padX, ty - fontPx / 2 - padY, m.width + padX * 2, fontPx + padY * 2);
    }
    oCtx.fillStyle = ov.color === 'white' ? '#ffffff' : '#000000';
    oCtx.fillText(ov.text, tw / 2, ty);
    const od = oCtx.getImageData(0, 0, tw, th).data;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const a = od[p + 3];
      if (a > 0) {
        const ovL = (od[p] * 77 + od[p + 1] * 150 + od[p + 2] * 29) >> 8;
        const alpha = a / 255;
        luma[i] = luma[i] * (1 - alpha) + ovL * alpha;
      }
    }
  }

  const effectiveDither: DitherMode =
    el.image.dither && el.image.dither !== 'inherit' ? el.image.dither : labelDither;
  const bias = el.image.thresholdBias || 0;
  const outImg = outCtx.createImageData(tw, th);
  const invert = Boolean(el.invert);

  applyDitherToLuma(
    luma,
    outImg.data,
    tw,
    th,
    effectiveDither,
    density,
    bias,
    invert,
    el.image.ditherOptions
  );

  outCtx.putImageData(outImg, 0, 0);

  // Apply simple-form / free-form cutout mask ('keep' inside or 'punch' hole) + optional crisp thermal outline
  if (el.cutout && el.cutout.shape !== 'none') {
    const cutoutCanvas = document.createElement('canvas');
    cutoutCanvas.width = tw;
    cutoutCanvas.height = th;
    const cCtx = cutoutCanvas.getContext('2d')!;
    cCtx.fillStyle = '#ffffff';
    cCtx.fillRect(0, 0, tw, th);

    const mode = el.cutout.mode || 'keep';
    if (mode === 'punch') {
      cCtx.drawImage(outCanvas, 0, 0);
      cCtx.save();
      if (traceCutoutPath(cCtx, el.cutout, 0, 0, tw, th)) {
        cCtx.fillStyle = '#ffffff';
        cCtx.fill();
      }
      cCtx.restore();
    } else {
      cCtx.save();
      if (traceCutoutPath(cCtx, el.cutout, 0, 0, tw, th)) {
        cCtx.clip();
        cCtx.drawImage(outCanvas, 0, 0);
      } else {
        cCtx.drawImage(outCanvas, 0, 0);
      }
      cCtx.restore();
    }

    const outlineMm = el.cutout.outlineMm ?? 0;
    if (outlineMm > 0.01) {
      const pxPerMm = tw / Math.max(1, el.w);
      const sw = Math.max(1, outlineMm * pxPerMm);
      cCtx.save();
      if (traceCutoutPath(cCtx, el.cutout, 0, 0, tw, th)) {
        cCtx.strokeStyle = '#000000';
        cCtx.lineWidth = sw;
        cCtx.lineJoin = 'round';
        cCtx.stroke();
      }
      cCtx.restore();
    }

    return { canvas: cutoutCanvas, histogram: prepared.histogram };
  }

  return { canvas: outCanvas, histogram: prepared.histogram };
}

export function computeDivideLayout(el: ImageElement, div: ImageDivideConfig) {
  const cols =
    div.mode === 'grid'
      ? Math.max(1, Math.min(8, Math.round(div.cols || 2)))
      : Math.max(1, Math.ceil(el.w / Math.max(10, Math.min(MAX_WIDTH_MM, div.tileWmm || 50))));
  const rows =
    div.mode === 'grid'
      ? Math.max(1, Math.min(8, Math.round(div.rows || 2)))
      : Math.max(1, Math.ceil((el.h || 40) / Math.max(10, Math.min(200, div.tileHmm || 40))));

  const overlapMm = Math.max(0, Math.min(10, div.overlapMm || 0));
  const tileWmm = Math.min(MAX_WIDTH_MM, Math.max(10, div.tileWmm || MAX_WIDTH_MM));
  const tileHmm = Math.min(200, Math.max(10, div.tileHmm || 40));
  const totalWmm = cols * tileWmm - (cols - 1) * overlapMm;
  const totalHmm = rows * tileHmm - (rows - 1) * overlapMm;
  return { cols, rows, tileWmm, tileHmm, overlapMm, totalWmm, totalHmm };
}

export async function renderDivideTiles(
  el: ImageElement,
  labelDither: DitherMode,
  density: number
): Promise<{ tiles: RenderedTile[]; contactSheet: HTMLCanvasElement; histogram: number[] }> {
  const div = el.image.divide!;
  const { cols, rows, tileWmm, tileHmm, overlapMm } = computeDivideLayout(el, div);
  const scale = DOTS_PER_MM;
  const marginDots = div.regMarks || div.tileLabels ? Math.round(2.8 * scale) : 0;

  const tileTotalW = Math.min(MAX_WIDTH_DOTS, Math.round(tileWmm * scale));
  const tileTotalH = Math.round(tileHmm * scale);
  const printableW = Math.max(32, tileTotalW - marginDots * 2);
  const printableH = Math.max(32, tileTotalH - marginDots * 2);
  const overlapDots = Math.round(overlapMm * scale);

  const masterW = cols * printableW - (cols - 1) * overlapDots;
  const masterH = rows * printableH - (rows - 1) * overlapDots;

  const { canvas: masterCanvas, histogram } = await processImageElementToCanvas(
    el,
    Math.min(4000, masterW),
    Math.min(4000, masterH),
    labelDither,
    density
  );
  const ratioX = masterCanvas.width / masterW;
  const ratioY = masterCanvas.height / masterH;

  const tiles: RenderedTile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = document.createElement('canvas');
      tile.width = tileTotalW;
      tile.height = tileTotalH;
      const tCtx = tile.getContext('2d')!;
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, tileTotalW, tileTotalH);

      const srcX = c * (printableW - overlapDots) * ratioX;
      const srcY = r * (printableH - overlapDots) * ratioY;
      tCtx.imageSmoothingEnabled = false;
      tCtx.drawImage(masterCanvas, srcX, srcY, printableW * ratioX, printableH * ratioY, marginDots, marginDots, printableW, printableH);

      if (div.regMarks && marginDots >= 14) {
        tCtx.strokeStyle = '#000000';
        tCtx.lineWidth = Math.max(2, Math.round(0.22 * scale));
        const len = Math.round(marginDots * 0.65);
        const corners = [
          [marginDots, marginDots, -1, -1],
          [tileTotalW - marginDots, marginDots, 1, -1],
          [marginDots, tileTotalH - marginDots, -1, 1],
          [tileTotalW - marginDots, tileTotalH - marginDots, 1, 1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          tCtx.beginPath();
          tCtx.moveTo(cx, cy);
          tCtx.lineTo(cx + dx * len, cy);
          tCtx.moveTo(cx, cy);
          tCtx.lineTo(cx, cy + dy * len);
          tCtx.stroke();
        }
      }

      if (div.tileLabels && marginDots >= 16) {
        tCtx.fillStyle = '#000000';
        tCtx.font = `700 ${Math.max(16, Math.round(marginDots * 0.56))}px "IBM Plex Mono", monospace`;
        tCtx.textAlign = 'center';
        tCtx.textBaseline = 'middle';
        tCtx.fillText(`R${r + 1},C${c + 1} · ${r * cols + c + 1}/${rows * cols}`, tileTotalW / 2, marginDots / 2);
      }

      tiles.push({ row: r, col: c, canvas: tile, widthDots: tileTotalW, heightDots: tileTotalH, wMm: tileWmm, hMm: tileHmm });
    }
  }

  const gap = Math.round(3 * scale);
  const sheetW = cols * tileTotalW + (cols + 1) * gap;
  const sheetH = rows * tileTotalH + (rows + 1) * gap;
  const maxSheetEdge = 1800;
  const ds = Math.min(1, maxSheetEdge / Math.max(sheetW, sheetH));
  const contactSheet = document.createElement('canvas');
  contactSheet.width = Math.max(1, Math.round(sheetW * ds));
  contactSheet.height = Math.max(1, Math.round(sheetH * ds));
  const sCtx = contactSheet.getContext('2d')!;
  sCtx.fillStyle = '#e5e7eb';
  sCtx.fillRect(0, 0, contactSheet.width, contactSheet.height);
  sCtx.imageSmoothingEnabled = false;

  for (const t of tiles) {
    const px = Math.round((gap + t.col * (tileTotalW + gap)) * ds);
    const py = Math.round((gap + t.row * (tileTotalH + gap)) * ds);
    const pw = Math.round(tileTotalW * ds);
    const ph = Math.round(tileTotalH * ds);
    sCtx.drawImage(t.canvas, px, py, pw, ph);
    sCtx.strokeStyle = '#6b7280';
    sCtx.lineWidth = 1;
    sCtx.strokeRect(px, py, pw, ph);
  }

  return { tiles, contactSheet, histogram };
}
