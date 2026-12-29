import { jsPDF } from 'jspdf';
import type { LabelScene } from '../types/studio';
import { DOTS_PER_MM } from '../types/studio';
import { renderScene } from '../engine/thermalEngine';
import { MAX_RECOMMENDED_ROLL_M } from './printPresets';

const MAX_MASTER_CANVAS_PIXELS = 16_000_000;
const MAX_MASTER_CANVAS_SIDE = 16_384;

export interface SplitPlan {
  splitCount: number;
  pageWidthMm: number;
  totalWidthMm: number;
  stripHeightMm: number;
  singleSetRollMm: number;
  totalRollMm: number;
  totalRollM: number;
  exceedsRollLimit: boolean;
  stripWidthDots: number;
  stripHeightDots: number;
}

export interface SplitStrip {
  index: number;
  canvas: HTMLCanvasElement;
  widthDots: number;
  heightDots: number;
  widthMm: number;
  heightMm: number;
}

export function computeSplitPlan(
  labelWmm: number,
  labelHmm: number,
  splitCount: number,
  pageWidthMm: number,
  copies: number
): SplitPlan {
  const count = Math.max(1, Math.min(24, Math.round(splitCount) || 1));
  const pageW = Math.max(10, Math.min(120, Number(pageWidthMm) || 50));
  const safeLabelW = Math.max(1, labelWmm);
  const safeLabelH = Math.max(1, labelHmm);
  const totalWidthMm = count * pageW;
  const stripHeightMm = safeLabelH * (totalWidthMm / safeLabelW);
  const singleSetRollMm = count * stripHeightMm;
  const safeCopies = Math.max(1, Math.round(copies) || 1);
  const totalRollMm = singleSetRollMm * safeCopies;
  const totalRollM = totalRollMm / 1000;

  return {
    splitCount: count,
    pageWidthMm: pageW,
    totalWidthMm,
    stripHeightMm,
    singleSetRollMm,
    totalRollMm,
    totalRollM,
    exceedsRollLimit: totalRollM > MAX_RECOMMENDED_ROLL_M,
    stripWidthDots: Math.max(8, Math.round(pageW * DOTS_PER_MM)),
    stripHeightDots: Math.max(8, Math.round(stripHeightMm * DOTS_PER_MM)),
  };
}

export async function renderSplitStrips(
  scene: LabelScene,
  plan: SplitPlan,
  options: { copyIndex?: number; serialNumber?: string | null } = {}
): Promise<{
  strips: SplitStrip[];
  contactSheet: HTMLCanvasElement;
  downscaled: boolean;
}> {
  const desiredScaleFactor = plan.totalWidthMm / Math.max(1, scene.label.w);
  const rawW = plan.totalWidthMm * DOTS_PER_MM;
  const rawH = plan.stripHeightMm * DOTS_PER_MM;

  let safetyFactor = 1;
  if (rawW > MAX_MASTER_CANVAS_SIDE) safetyFactor = Math.min(safetyFactor, MAX_MASTER_CANVAS_SIDE / rawW);
  if (rawH > MAX_MASTER_CANVAS_SIDE) safetyFactor = Math.min(safetyFactor, MAX_MASTER_CANVAS_SIDE / rawH);
  const rawPixels = rawW * rawH;
  if (rawPixels > MAX_MASTER_CANVAS_PIXELS) {
    safetyFactor = Math.min(safetyFactor, Math.sqrt(MAX_MASTER_CANVAS_PIXELS / rawPixels));
  }

  const downscaled = safetyFactor < 0.999;
  const effScaleFactor = desiredScaleFactor * safetyFactor;

  const master = await renderScene(scene, {
    scaleFactor: effScaleFactor,
    copyIndex: options.copyIndex ?? 0,
    serialNumber: options.serialNumber ?? null,
  });

  const masterCanvas = master.canvas;
  const masterW = masterCanvas.width;
  const masterH = masterCanvas.height;

  const targetStripW = Math.max(8, Math.round(masterW / plan.splitCount));
  const strips: SplitStrip[] = [];

  for (let i = 0; i < plan.splitCount; i++) {
    const sx = Math.round((i * masterW) / plan.splitCount);
    const nextSx = i === plan.splitCount - 1 ? masterW : Math.round(((i + 1) * masterW) / plan.splitCount);
    const sw = Math.max(1, nextSx - sx);

    const stripCanvas = document.createElement('canvas');
    stripCanvas.width = i === plan.splitCount - 1 ? sw : targetStripW;
    stripCanvas.height = masterH;
    const ctx = stripCanvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, stripCanvas.width, stripCanvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(masterCanvas, sx, 0, sw, masterH, 0, 0, stripCanvas.width, masterH);

    strips.push({
      index: i,
      canvas: stripCanvas,
      widthDots: stripCanvas.width,
      heightDots: masterH,
      widthMm: plan.pageWidthMm,
      heightMm: plan.stripHeightMm,
    });
  }

  // Build visual contact sheet showing cut seams and strip numbers
  const previewMaxW = 1400;
  const previewScale = Math.min(1, previewMaxW / Math.max(1, masterW));
  const contactSheet = document.createElement('canvas');
  contactSheet.width = Math.max(120, Math.round(masterW * previewScale));
  contactSheet.height = Math.max(80, Math.round(masterH * previewScale));
  const pCtx = contactSheet.getContext('2d')!;
  pCtx.fillStyle = '#ffffff';
  pCtx.fillRect(0, 0, contactSheet.width, contactSheet.height);
  pCtx.drawImage(masterCanvas, 0, 0, contactSheet.width, contactSheet.height);

  for (let i = 0; i < plan.splitCount; i++) {
    const x0 = Math.round((i * contactSheet.width) / plan.splitCount);
    const x1 = Math.round(((i + 1) * contactSheet.width) / plan.splitCount);
    if (i > 0) {
      pCtx.save();
      pCtx.strokeStyle = '#e85d2a';
      pCtx.lineWidth = Math.max(2, Math.round(contactSheet.width * 0.0025));
      pCtx.setLineDash([8, 6]);
      pCtx.beginPath();
      pCtx.moveTo(x0, 0);
      pCtx.lineTo(x0, contactSheet.height);
      pCtx.stroke();
      pCtx.restore();
    }

    const badgeText = `${i + 1}/${plan.splitCount}`;
    const fontSize = Math.max(11, Math.min(22, Math.round((x1 - x0) * 0.14)));
    pCtx.save();
    pCtx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const metrics = pCtx.measureText(badgeText);
    const padX = Math.max(5, Math.round(fontSize * 0.45));
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + Math.max(6, Math.round(fontSize * 0.4));
    const bx = x0 + Math.max(4, Math.round((x1 - x0 - boxW) / 2));
    const by = 8;
    if (boxW < x1 - x0 - 4) {
      pCtx.fillStyle = 'rgba(232, 93, 42, 0.92)';
      pCtx.fillRect(bx, by, boxW, boxH);
      pCtx.fillStyle = '#ffffff';
      pCtx.textBaseline = 'middle';
      pCtx.textAlign = 'center';
      pCtx.fillText(badgeText, bx + boxW / 2, by + boxH / 2 + 0.5);
    }
    pCtx.restore();
  }

  return { strips, contactSheet, downscaled };
}

export function exportPagesToPdf(
  pages: Array<{ canvas: HTMLCanvasElement; widthMm: number; heightMm: number }>,
  filename: string
): void {
  if (pages.length === 0) return;
  const first = pages[0];
  const firstOrientation = first.widthMm > first.heightMm ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    unit: 'mm',
    format: [first.widthMm, first.heightMm],
    orientation: firstOrientation,
    compress: true,
  });

  pages.forEach((page, idx) => {
    const orientation = page.widthMm > page.heightMm ? 'landscape' : 'portrait';
    if (idx > 0) {
      doc.addPage([page.widthMm, page.heightMm], orientation);
    }
    const imgData = page.canvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', 0, 0, page.widthMm, page.heightMm, undefined, 'FAST');
  });

  doc.save(filename);
}
