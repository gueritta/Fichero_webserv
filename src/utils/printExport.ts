import JSZip from 'jszip';
import type { LabelScene, PrinterStatus } from '../types/studio';
import {
  canvasToBlob,
  encodeGsV0,
  makeThumbnailDataUrl,
  renderScene,
} from '../engine/thermalEngine';
import { downloadBlob } from './storage';
import { printerClient } from './printerClient';
import {
  buildDensityPacketHex,
  type StudioLogLevel,
  type StudioLogSource,
} from './studioLog';
import {
  exportPagesToPdf,
  renderSplitStrips,
  type SplitPlan,
  type SplitStrip,
} from './printSplitPdf';
import {
  buildBatchPdfFilename,
  buildBatchZipFilename,
  buildSingleGsV0Filename,
  buildSinglePdfFilename,
  buildSinglePngFilename,
  buildSplitGsV0ZipFilename,
  buildSplitPdfFilename,
  buildSplitZipFilename,
  mapHardwareDensity,
} from '../components/print-review/printReviewConfig';

export interface PrintJobLogPayload {
  copies: number;
  mode: 'single' | 'nup' | 'divide' | 'batch';
  status: 'queued' | 'sent' | 'exported' | 'failed';
  widthDots: number;
  heightDots: number;
  note?: string;
  thumbUrl?: string;
}

export interface PrintExportContext {
  scene: LabelScene;
  printer: PrinterStatus;
  copies: number;
  previewCopyIdx: number;
  splitEnabled: boolean;
  splitPlan: SplitPlan;
  splitStrips: SplitStrip[];
  nativeCanvas: HTMLCanvasElement;
  dims: { w: number; h: number; gsBytes: number; wBytes: number };
  hasCounter: boolean;
  onLogJob: (job: PrintJobLogPayload) => void;
  onLog?: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  onToast: (msg: string) => void;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Our bridge's /print-pages takes the RAW 1-bit raster (wBytes*height,
 * MSB-first, 1=black) and builds the GS v 0 header itself. encodeGsV0()
 * returns header+payload, so strip the 8-byte header before base64.
 */
function encodeRasterPage(canvas: HTMLCanvasElement): [string, number, number] {
  const gs = encodeGsV0(canvas);
  if (gs.widthBytes !== Math.ceil(canvas.width / 8) || gs.heightDots !== canvas.height) {
    throw new Error('Raster geometry mismatch');
  }
  return [bytesToBase64(gs.bytes.slice(8)), gs.widthBytes, gs.heightDots];
}

export async function exportPrintToPdf(ctx: PrintExportContext): Promise<void> {
  const {
    scene,
    printer,
    copies,
    previewCopyIdx,
    splitEnabled,
    splitPlan,
    splitStrips,
    nativeCanvas,
    dims,
    hasCounter,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const pages: Array<{ canvas: HTMLCanvasElement; widthMm: number; heightMm: number }> = [];
    const copyRuns = hasCounter ? copies : 1;
    for (let c = 0; c < copyRuns; c++) {
      const stripSet =
        c === previewCopyIdx
          ? splitStrips
          : (await renderSplitStrips(scene, splitPlan, { copyIndex: c, serialNumber: printer.serial })).strips;
      for (const s of stripSet) {
        pages.push({ canvas: s.canvas, widthMm: s.widthMm, heightMm: s.heightMm });
      }
    }
    exportPagesToPdf(pages, buildSplitPdfFilename(splitPlan.splitCount, splitPlan.pageWidthMm));
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: dims.w,
      heightDots: dims.h,
      note: `PDF exported (${pages.length} strip page${pages.length === 1 ? '' : 's'})`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${pages.length}-page split PDF`);
    return;
  }

  if (hasCounter && copies > 1) {
    const pages: Array<{ canvas: HTMLCanvasElement; widthMm: number; heightMm: number }> = [];
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: 1.0,
        copyIndex: i,
        serialNumber: printer.serial,
      });
      pages.push({ canvas: res.canvas, widthMm: scene.label.w, heightMm: scene.label.h });
    }
    exportPagesToPdf(pages, buildBatchPdfFilename(copies));
    onLogJob({
      copies,
      mode: 'batch',
      status: 'exported',
      widthDots: dims.w,
      heightDots: dims.h,
      note: `${copies}-page PDF exported`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${copies}-page batch PDF`);
    return;
  }

  exportPagesToPdf(
    [{ canvas: nativeCanvas, widthMm: scene.label.w, heightMm: scene.label.h }],
    buildSinglePdfFilename(scene.label.w, scene.label.h)
  );
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: dims.w,
    heightDots: dims.h,
    note: 'PDF exported',
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast('Exported label to PDF');
}

export async function exportPrintToPngOrZip(ctx: PrintExportContext): Promise<void> {
  const {
    scene,
    printer,
    copies,
    splitEnabled,
    splitStrips,
    nativeCanvas,
    dims,
    hasCounter,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const zip = new JSZip();
    for (const strip of splitStrips) {
      const blob = await canvasToBlob(strip.canvas);
      zip.file(`strip_${strip.index + 1}_of_${splitStrips.length}.png`, blob);
    }
    zip.file('contact_sheet.png', await canvasToBlob(nativeCanvas));
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildSplitZipFilename(splitStrips.length));
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: dims.w,
      heightDots: dims.h,
      note: `${splitStrips.length} split strips ZIP exported`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${splitStrips.length}-strip ZIP archive`);
    return;
  }

  if (hasCounter && copies > 1) {
    const zip = new JSZip();
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: 1.0,
        copyIndex: i,
        serialNumber: printer.serial,
      });
      zip.file(`label_${String(i + 1).padStart(3, '0')}.png`, await canvasToBlob(res.canvas));
    }
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildBatchZipFilename(copies));
    onLogJob({
      copies,
      mode: 'batch',
      status: 'exported',
      widthDots: dims.w,
      heightDots: dims.h,
      note: `${copies} stamped PNGs exported`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${copies} stamped labels as ZIP`);
    return;
  }

  const blob = await canvasToBlob(nativeCanvas);
  downloadBlob(blob, buildSinglePngFilename(scene.label.w, scene.label.h, dims.w, dims.h));
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: dims.w,
    heightDots: dims.h,
    note: '1-bit PNG exported',
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast('Exported native 1-bit PNG');
}

export async function exportPrintToGsV0(ctx: PrintExportContext): Promise<void> {
  const {
    scene,
    copies,
    splitEnabled,
    splitStrips,
    nativeCanvas,
    dims,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const zip = new JSZip();
    splitStrips.forEach((strip) => {
      const gs = encodeGsV0(strip.canvas);
      zip.file(`strip_${strip.index + 1}_of_${splitStrips.length}.bin`, gs.bytes);
    });
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildSplitGsV0ZipFilename(splitStrips.length));
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: dims.w,
      heightDots: dims.h,
      note: `${splitStrips.length} GS v 0 split strips exported`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${splitStrips.length} GS v 0 strips`);
    return;
  }

  const gs = encodeGsV0(nativeCanvas);
  downloadBlob(
    new Blob([new Uint8Array(gs.bytes)], { type: 'application/octet-stream' }),
    buildSingleGsV0Filename(dims.w, dims.h, scene.density)
  );
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: dims.w,
    heightDots: dims.h,
    note: `GS v 0 binary (${Math.round(gs.bytes.length / 1024)} KB)`,
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast(`Exported raw GS v 0 raster (${(gs.bytes.length / 1024).toFixed(1)} KB)`);
}

export async function sendPrintToBridgeOrQueue(
  ctx: PrintExportContext
): Promise<'queued' | 'sent'> {
  const {
    scene,
    printer,
    copies,
    previewCopyIdx,
    splitEnabled,
    splitPlan,
    splitStrips,
    nativeCanvas,
    dims,
    hasCounter,
    onLogJob,
    onLog,
    onToast,
  } = ctx;

  const thumbUrl = makeThumbnailDataUrl(nativeCanvas);
  const transportKind = printerClient.getTransportKind();
  const webbleConnected = printerClient.isWebBleConnected();
  const ready =
    transportKind === 'webble' ? webbleConnected : Boolean(printer.bridgeUrl.trim()) && printer.connected;

  if (!ready) {
    onLogJob({
      copies,
      mode: splitEnabled ? 'divide' : scene.nup.enabled ? 'nup' : copies > 1 && hasCounter ? 'batch' : 'single',
      status: 'queued',
      widthDots: dims.w,
      heightDots: dims.h,
      note: 'Staged in local queue (printer offline)',
      thumbUrl,
    });
    onToast(
      transportKind === 'webble'
        ? 'Not connected — tap Connect (Printer) then try again, or export PDF / PNG / GS v 0'
        : 'Added to print queue — configure a bridge URL or export PDF / PNG / GS v 0'
    );
    return 'queued';
  }

  let pages: Array<[string, number, number]>;
  if (splitEnabled && splitStrips.length > 0) {
    pages = [];
    for (let c = 0; c < copies; c++) {
      const stripSet =
        hasCounter && c !== previewCopyIdx
          ? (await renderSplitStrips(scene, splitPlan, { copyIndex: c, serialNumber: printer.serial })).strips
          : splitStrips;
      for (const s of stripSet) {
        pages.push(encodeRasterPage(s.canvas));
      }
    }
  } else if (hasCounter && copies > 1) {
    pages = [];
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: 1.0,
        copyIndex: i,
        serialNumber: printer.serial,
      });
      pages.push(encodeRasterPage(res.canvas));
    }
  } else {
    const res = await renderScene(scene, {
      scaleFactor: 1.0,
      copyIndex: previewCopyIdx,
      serialNumber: printer.serial,
    });
    const page = encodeRasterPage(res.canvas);
    pages = Array.from({ length: copies }, () => page);
  }

  const totalBytes = pages.reduce((sum, p) => sum + p[1] * p[2], 0);
  onLog?.(
    'packet',
    'print',
    `print → ${transportKind} (${pages.length} page(s))`,
    `D${scene.density} S${scene.speed} · ${buildDensityPacketHex(scene.density)} · ${pages.length} page(s) · ${dims.wBytes}B×${dims.h} (${totalBytes.toLocaleString()} B)`
  );

  const res = await printerClient.sendPages(pages, 1, mapHardwareDensity(scene.density));
  if (!res.ok) throw new Error(res.error || 'print job failed');

  onLog?.('info', 'print', 'Print job accepted', `${pages.length} page(s)`);
  onLogJob({
    copies,
    mode: splitEnabled ? 'divide' : scene.nup.enabled ? 'nup' : 'single',
    status: 'sent',
    widthDots: dims.w,
    heightDots: dims.h,
    note: `Sent via ${transportKind} (density ${scene.density})`,
    thumbUrl,
  });
  onToast(
    `Sent ${splitEnabled ? `${pages.length} split strip${pages.length === 1 ? '' : 's'}` : `${copies} label(s)`} to printer`
  );
  return 'sent';
}
