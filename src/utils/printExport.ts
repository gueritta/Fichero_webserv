import JSZip from 'jszip';
import {
  DOTS_PER_MM,
  MAX_BORDERLESS_MM,
  MAX_WIDTH_BYTES,
  MAX_WIDTH_DOTS,
  type DitherMode,
  type LabelScene,
  type PrinterStatus,
  type PrintJob,
} from '../types/studio';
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
  computeExportPixelInfo,
  computePdfScaleFactor,
  exportPagesToPdf,
  PDF_EXPORT_DPI,
  renderSplitStrips,
  type SplitPlan,
  type SplitStrip,
} from './printSplitPdf';
import {
  addPdfTextLayer,
  addPdfTextLayerForScene,
} from './pdfTextLayer';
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
  status: PrintJob['status'];
  widthDots: number;
  heightDots: number;
  dpi?: number;
  pages?: number;
  totalBytes?: number;
  transport?: 'webble' | 'bridge' | 'local';
  dither?: DitherMode;
  startedAt?: number;
  finishedAt?: number;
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
  exportDpi?: number;
  maxHeadWidthDots?: number;
  onLogJob: (job: PrintJobLogPayload) => PrintJob | void;
  onDispatchStart?: (job: PrintJobLogPayload) => PrintJob | void;
  onUpdateJobStatus?: (
    id: string,
    status: PrintJob['status'],
    patch?: Partial<Pick<PrintJob, 'note' | 'finishedAt' | 'widthDots' | 'heightDots' | 'dpi' | 'pages' | 'totalBytes'>>
  ) => void;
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
    exportDpi = PDF_EXPORT_DPI,
    maxHeadWidthDots,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const pages: Array<{
      canvas: HTMLCanvasElement;
      widthMm: number;
      heightMm: number;
      addTextLayer?: (doc: import('jspdf').jsPDF) => void;
    }> = [];
    const copyRuns = hasCounter ? copies : 1;
    const scaleX = splitPlan.totalWidthMm / Math.max(1, scene.label.w);
    const scaleY = splitPlan.stripHeightMm / Math.max(1, scene.label.h);
    let effectiveDpi = exportDpi;
    for (let c = 0; c < copyRuns; c++) {
      const rendered = await renderSplitStrips(scene, splitPlan, {
        copyIndex: c,
        serialNumber: printer.serial,
        targetDpi: exportDpi,
        skipContactSheet: true,
      });
      effectiveDpi = rendered.effectiveDpi;
      for (const s of rendered.strips) {
        pages.push({
          canvas: s.canvas,
          widthMm: s.widthMm,
          heightMm: s.heightMm,
          addTextLayer: (doc) =>
            addPdfTextLayer(doc, scene, {
              copyIndex: c,
              serialNumber: printer.serial,
              offsetXMm: -s.index * splitPlan.pageWidthMm,
              scaleX,
              scaleY,
              clipWidthMm: s.widthMm,
              clipHeightMm: s.heightMm,
            }),
        });
      }
    }
    exportPagesToPdf(pages, buildSplitPdfFilename(splitPlan.splitCount, splitPlan.pageWidthMm));
    const sample = pages[0]?.canvas;
    const resNote = sample ? `${sample.width}×${sample.height} px/strip · ${effectiveDpi} DPI` : `${effectiveDpi} DPI`;
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: sample?.width || dims.w,
      heightDots: sample?.height || dims.h,
      note: `Full-res PDF + text layer (${pages.length} strip page${pages.length === 1 ? '' : 's'}, ${resNote})`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${pages.length}-page full-res PDF with real text (${resNote})`);
    return;
  }

  const pdfRes = computePdfScaleFactor(scene.label.w, scene.label.h, exportDpi);
  const isBorderless = Boolean(scene.borderless);
  const headLimitDots = Math.min(
    MAX_WIDTH_DOTS,
    maxHeadWidthDots && maxHeadWidthDots > 0 ? Math.round(maxHeadWidthDots) : MAX_WIDTH_DOTS
  );
  const pdfTargetWidthDots = isBorderless
    ? Math.max(headLimitDots, Math.round(headLimitDots * pdfRes.scaleFactor))
    : undefined;

  if (hasCounter && copies > 1) {
    const pages: Array<{
      canvas: HTMLCanvasElement;
      widthMm: number;
      heightMm: number;
      addTextLayer?: (doc: import('jspdf').jsPDF) => void;
    }> = [];
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: pdfRes.scaleFactor,
        copyIndex: i,
        serialNumber: printer.serial,
        skipInkLayer: true,
        targetWidthDots: pdfTargetWidthDots,
        trimMargins: isBorderless,
      });
      const pageWMm = isBorderless ? MAX_BORDERLESS_MM : scene.label.w;
      const pageHMm = isBorderless
        ? Math.max(5, Number((pageWMm * (res.canvas.height / Math.max(1, res.canvas.width))).toFixed(2)))
        : scene.label.h;
      const trim = res.trimmedRegionMm;
      pages.push({
        canvas: res.canvas,
        widthMm: pageWMm,
        heightMm: pageHMm,
        addTextLayer: (doc) => {
          if (isBorderless && trim && !scene.nup.enabled) {
            const scaleX = pageWMm / Math.max(0.2, trim.wMm);
            const scaleY = pageHMm / Math.max(0.2, trim.hMm);
            addPdfTextLayer(doc, scene, {
              copyIndex: i,
              serialNumber: printer.serial,
              offsetXMm: -trim.xMm * scaleX,
              offsetYMm: -trim.yMm * scaleY,
              scaleX,
              scaleY,
              clipWidthMm: pageWMm,
              clipHeightMm: pageHMm,
            });
            return;
          }
          addPdfTextLayerForScene(doc, scene, pageWMm, pageHMm, i, printer.serial);
        },
      });
    }
    exportPagesToPdf(pages, buildBatchPdfFilename(copies));
    const sample = pages[0]?.canvas;
    const resNote = sample ? `${sample.width}×${sample.height} px · ${pdfRes.effectiveDpi} DPI` : `${pdfRes.effectiveDpi} DPI`;
    onLogJob({
      copies,
      mode: 'batch',
      status: 'exported',
      widthDots: sample?.width || dims.w,
      heightDots: sample?.height || dims.h,
      note: `${copies}-page full-res PDF + text layer (${resNote})`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${copies}-page full-res PDF with real text (${resNote})`);
    return;
  }

  const fullRes = await renderScene(scene, {
    scaleFactor: pdfRes.scaleFactor,
    copyIndex: previewCopyIdx,
    serialNumber: printer.serial,
    skipInkLayer: true,
    targetWidthDots: pdfTargetWidthDots,
    trimMargins: isBorderless,
  });
  const pageWMm = isBorderless ? MAX_BORDERLESS_MM : scene.label.w;
  const pageHMm = isBorderless
    ? Math.max(5, Number((pageWMm * (fullRes.canvas.height / Math.max(1, fullRes.canvas.width))).toFixed(2)))
    : scene.label.h;
  const trim = fullRes.trimmedRegionMm;
  exportPagesToPdf(
    [
      {
        canvas: fullRes.canvas,
        widthMm: pageWMm,
        heightMm: pageHMm,
        addTextLayer: (doc) => {
          if (isBorderless && trim && !scene.nup.enabled) {
            const scaleX = pageWMm / Math.max(0.2, trim.wMm);
            const scaleY = pageHMm / Math.max(0.2, trim.hMm);
            addPdfTextLayer(doc, scene, {
              copyIndex: previewCopyIdx,
              serialNumber: printer.serial,
              offsetXMm: -trim.xMm * scaleX,
              offsetYMm: -trim.yMm * scaleY,
              scaleX,
              scaleY,
              clipWidthMm: pageWMm,
              clipHeightMm: pageHMm,
            });
            return;
          }
          addPdfTextLayerForScene(
            doc,
            scene,
            pageWMm,
            pageHMm,
            previewCopyIdx,
            printer.serial
          );
        },
      },
    ],
    buildSinglePdfFilename(Math.round(pageWMm), Math.round(pageHMm))
  );
  const resNote = `${fullRes.canvas.width}×${fullRes.canvas.height} px · ${pdfRes.effectiveDpi} DPI`;
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: fullRes.canvas.width,
    heightDots: fullRes.canvas.height,
    note: `Full-res PDF + text layer (${resNote})`,
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast(`Exported full-res PDF with real text (${resNote})`);
}

export async function exportPrintToPngOrZip(ctx: PrintExportContext): Promise<void> {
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
    exportDpi = PDF_EXPORT_DPI,
    maxHeadWidthDots,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const zip = new JSZip();
    const rendered = await renderSplitStrips(scene, splitPlan, {
      copyIndex: previewCopyIdx,
      serialNumber: printer.serial,
      targetDpi: exportDpi,
      skipContactSheet: true,
    });
    for (const strip of rendered.strips) {
      const blob = await canvasToBlob(strip.canvas);
      zip.file(`strip_${strip.index + 1}_of_${rendered.strips.length}.png`, blob);
    }
    zip.file('contact_sheet.png', await canvasToBlob(nativeCanvas));
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildSplitZipFilename(rendered.strips.length));
    const sample = rendered.strips[0]?.canvas;
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: sample?.width || dims.w,
      heightDots: sample?.height || dims.h,
      note: `${rendered.strips.length} split strips ZIP exported (${rendered.effectiveDpi} DPI)`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${rendered.strips.length}-strip ZIP (${rendered.effectiveDpi} DPI)`);
    return;
  }

  const pngRes = computePdfScaleFactor(scene.label.w, scene.label.h, exportDpi);
  const headLimitDots = Math.min(
    MAX_WIDTH_DOTS,
    maxHeadWidthDots && maxHeadWidthDots > 0 ? Math.round(maxHeadWidthDots) : MAX_WIDTH_DOTS
  );
  const pngTargetWidthDots = scene.borderless
    ? Math.max(headLimitDots, Math.round(headLimitDots * pngRes.scaleFactor))
    : undefined;
  const pngMaxWidthDots = pngRes.scaleFactor <= 1.05 ? headLimitDots : undefined;

  if (hasCounter && copies > 1) {
    const zip = new JSZip();
    let sampleW = dims.w;
    let sampleH = dims.h;
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: pngRes.scaleFactor,
        copyIndex: i,
        serialNumber: printer.serial,
        skipInkLayer: true,
        targetWidthDots: pngTargetWidthDots,
        maxWidthDots: pngMaxWidthDots,
        trimMargins: Boolean(scene.borderless),
      });
      if (i === 0) {
        sampleW = res.canvas.width;
        sampleH = res.canvas.height;
      }
      zip.file(`label_${String(i + 1).padStart(3, '0')}.png`, await canvasToBlob(res.canvas));
    }
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildBatchZipFilename(copies));
    onLogJob({
      copies,
      mode: 'batch',
      status: 'exported',
      widthDots: sampleW,
      heightDots: sampleH,
      note: `${copies} stamped PNGs exported (${sampleW}×${sampleH} px · ${pngRes.effectiveDpi} DPI)`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${copies} PNGs at ${pngRes.effectiveDpi} DPI`);
    return;
  }

  const fullRes = await renderScene(scene, {
    scaleFactor: pngRes.scaleFactor,
    copyIndex: previewCopyIdx,
    serialNumber: printer.serial,
    skipInkLayer: true,
    targetWidthDots: pngTargetWidthDots,
    maxWidthDots: pngMaxWidthDots,
    trimMargins: Boolean(scene.borderless),
  });
  const blob = await canvasToBlob(fullRes.canvas);
  downloadBlob(
    blob,
    buildSinglePngFilename(scene.label.w, scene.label.h, fullRes.canvas.width, fullRes.canvas.height)
  );
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: fullRes.canvas.width,
    heightDots: fullRes.canvas.height,
    note: `1-bit PNG exported (${fullRes.canvas.width}×${fullRes.canvas.height} px · ${pngRes.effectiveDpi} DPI)`,
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast(`Exported ${fullRes.canvas.width}×${fullRes.canvas.height} px PNG (${pngRes.effectiveDpi} DPI)`);
}

export async function exportPrintToGsV0(ctx: PrintExportContext): Promise<void> {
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
    exportDpi = PDF_EXPORT_DPI,
    maxHeadWidthDots,
    onLogJob,
    onToast,
  } = ctx;

  if (splitEnabled && splitStrips.length > 0) {
    const zip = new JSZip();
    const rendered = await renderSplitStrips(scene, splitPlan, {
      copyIndex: previewCopyIdx,
      serialNumber: printer.serial,
      targetDpi: exportDpi,
      skipContactSheet: true,
    });
    rendered.strips.forEach((strip) => {
      const gs = encodeGsV0(strip.canvas);
      zip.file(`strip_${strip.index + 1}_of_${rendered.strips.length}.bin`, gs.bytes);
    });
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, buildSplitGsV0ZipFilename(rendered.strips.length));
    const sample = rendered.strips[0]?.canvas;
    onLogJob({
      copies,
      mode: 'divide',
      status: 'exported',
      widthDots: sample?.width || dims.w,
      heightDots: sample?.height || dims.h,
      note: `${rendered.strips.length} GS v 0 split strips exported (${rendered.effectiveDpi} DPI)`,
      thumbUrl: makeThumbnailDataUrl(nativeCanvas),
    });
    onToast(`Exported ${rendered.strips.length} GS v 0 strips (${rendered.effectiveDpi} DPI)`);
    return;
  }

  const gsRes = computePdfScaleFactor(scene.label.w, scene.label.h, exportDpi);
  const headLimitDots = Math.min(
    MAX_WIDTH_DOTS,
    maxHeadWidthDots && maxHeadWidthDots > 0 ? Math.round(maxHeadWidthDots) : MAX_WIDTH_DOTS
  );
  const gsTargetWidthDots = scene.borderless
    ? Math.max(headLimitDots, Math.round(headLimitDots * gsRes.scaleFactor))
    : undefined;
  const gsMaxWidthDots = gsRes.scaleFactor <= 1.05 ? headLimitDots : undefined;
  const fullRes = await renderScene(scene, {
    scaleFactor: gsRes.scaleFactor,
    copyIndex: previewCopyIdx,
    serialNumber: printer.serial,
    skipInkLayer: true,
    targetWidthDots: gsTargetWidthDots,
    maxWidthDots: gsMaxWidthDots,
    trimMargins: Boolean(scene.borderless),
  });
  const gs = encodeGsV0(fullRes.canvas);
  downloadBlob(
    new Blob([new Uint8Array(gs.bytes)], { type: 'application/octet-stream' }),
    buildSingleGsV0Filename(fullRes.canvas.width, fullRes.canvas.height, scene.density)
  );
  onLogJob({
    copies,
    mode: scene.nup.enabled ? 'nup' : 'single',
    status: 'exported',
    widthDots: fullRes.canvas.width,
    heightDots: fullRes.canvas.height,
    note: `GS v 0 binary (${fullRes.canvas.width}×${fullRes.canvas.height} dots · ${gsRes.effectiveDpi} DPI · ${Math.round(gs.bytes.length / 1024)} KB)`,
    thumbUrl: makeThumbnailDataUrl(nativeCanvas),
  });
  onToast(
    `Exported GS v 0 raster ${fullRes.canvas.width}×${fullRes.canvas.height} dots (${gsRes.effectiveDpi} DPI, ${(gs.bytes.length / 1024).toFixed(1)} KB)`
  );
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
    maxHeadWidthDots,
    onLogJob,
    onDispatchStart,
    onUpdateJobStatus,
    onLog,
    onToast,
  } = ctx;

  // Direct thermal hardware always prints at native 203 DPI (1:1 physical scale).
  // exportDpi only controls file exports (PDF / PNG / GS v 0).
  const nativeDpi = Math.round(DOTS_PER_MM * 25.4);
  const headLimitDots = Math.min(
    MAX_WIDTH_DOTS,
    maxHeadWidthDots && maxHeadWidthDots > 0 ? Math.round(maxHeadWidthDots) : MAX_WIDTH_DOTS
  );
  const targetWidthDots = scene.borderless && !splitEnabled ? headLimitDots : undefined;

  const thumbUrl = makeThumbnailDataUrl(nativeCanvas);
  const transportKind = printerClient.getTransportKind();
  const webbleConnected = printerClient.isWebBleConnected();
  const ready =
    transportKind === 'webble' ? webbleConnected : Boolean(printer.bridgeUrl.trim()) && printer.connected;
  const mode: PrintJobLogPayload['mode'] = splitEnabled
    ? 'divide'
    : scene.nup.enabled
    ? 'nup'
    : copies > 1 && hasCounter
    ? 'batch'
    : 'single';
  const estPages = splitEnabled ? Math.max(1, splitPlan.splitCount) * copies : copies;

  if (!ready) {
    const estRes = computeExportPixelInfo(
      splitEnabled ? splitPlan.pageWidthMm : scene.label.w,
      splitEnabled ? splitPlan.stripHeightMm : scene.label.h,
      nativeDpi
    );
    const clampedEstW = targetWidthDots
      ? targetWidthDots
      : Math.min(headLimitDots, estRes.widthPx || dims.w);
    const clampedEstH =
      estRes.widthPx > 0 && clampedEstW !== estRes.widthPx
        ? Math.max(16, Math.round(estRes.heightPx * (clampedEstW / estRes.widthPx)))
        : estRes.heightPx || dims.h;
    const estWBytes = Math.ceil(clampedEstW / 8);
    onLogJob({
      copies,
      mode,
      status: 'queued',
      widthDots: clampedEstW || dims.w,
      heightDots: clampedEstH || dims.h,
      dpi: estRes.effectiveDpi,
      pages: estPages,
      totalBytes: estWBytes * clampedEstH * estPages,
      transport: 'local',
      dither: scene.dither,
      note: scene.borderless && !splitEnabled ? 'Staged borderless 1648d (printer offline)' : 'Staged in local queue (printer offline)',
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
  let sentW = dims.w;
  let sentH = dims.h;
  let sentDpi = nativeDpi;
  if (splitEnabled && splitStrips.length > 0) {
    pages = [];
    for (let c = 0; c < copies; c++) {
      const rendered = await renderSplitStrips(scene, splitPlan, {
        copyIndex: hasCounter ? c : previewCopyIdx,
        serialNumber: printer.serial,
        targetDpi: nativeDpi,
        skipContactSheet: true,
        maxWidthDots: headLimitDots,
      });
      sentDpi = rendered.effectiveDpi;
      for (const s of rendered.strips) {
        if (pages.length === 0) {
          sentW = s.canvas.width;
          sentH = s.canvas.height;
        }
        pages.push(encodeRasterPage(s.canvas));
      }
    }
  } else if (hasCounter && copies > 1) {
    pages = [];
    for (let i = 0; i < copies; i++) {
      const res = await renderScene(scene, {
        scaleFactor: 1,
        copyIndex: i,
        serialNumber: printer.serial,
        skipInkLayer: true,
        targetWidthDots,
        maxWidthDots: headLimitDots,
        trimMargins: Boolean(scene.borderless && !splitEnabled),
      });
      if (i === 0) {
        sentW = res.canvas.width;
        sentH = res.canvas.height;
      }
      pages.push(encodeRasterPage(res.canvas));
    }
  } else {
    const res = await renderScene(scene, {
      scaleFactor: 1,
      copyIndex: previewCopyIdx,
      serialNumber: printer.serial,
      skipInkLayer: true,
      targetWidthDots,
      maxWidthDots: headLimitDots,
      trimMargins: Boolean(scene.borderless && !splitEnabled),
    });
    sentW = res.canvas.width;
    sentH = res.canvas.height;
    const page = encodeRasterPage(res.canvas);
    pages = Array.from({ length: copies }, () => page);
  }

  const sentWBytes = Math.ceil(sentW / 8);
  if (sentW > headLimitDots || sentWBytes > MAX_WIDTH_BYTES) {
    throw new Error(
      `Label width (${sentW} dots · ${sentWBytes} B/row) exceeds FICHERO_6181 head max (${headLimitDots} dots · ${MAX_WIDTH_BYTES} B/row).`
    );
  }
  const totalBytes = pages.reduce((sum, p) => sum + p[1] * p[2], 0);
  const startedAt = Date.now();
  onLog?.(
    'packet',
    'print',
    `print → ${transportKind} (${pages.length} page(s) @ ${sentDpi} DPI)`,
    `D${scene.density} S${scene.speed} · ${buildDensityPacketHex(scene.density)} · ${pages.length} page(s) · ${sentWBytes}B×${sentH} (${sentW}×${sentH} dots, ${totalBytes.toLocaleString()} B)`
  );

  const startedPayload: PrintJobLogPayload = {
    copies,
    mode,
    status: 'printing',
    widthDots: sentW,
    heightDots: sentH,
    dpi: sentDpi,
    pages: pages.length,
    totalBytes,
    transport: transportKind,
    dither: scene.dither,
    startedAt,
    note: `Dispatching via ${transportKind} (${pages.length} page${pages.length === 1 ? '' : 's'} @ ${sentDpi} DPI)`,
    thumbUrl,
  };
  const activeJob = onDispatchStart?.(startedPayload);

  try {
    const res = await printerClient.sendPages(pages, 1, mapHardwareDensity(scene.density));
    if (!res.ok) throw new Error(res.error || 'print job failed');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (activeJob && onUpdateJobStatus) {
      onUpdateJobStatus(activeJob.id, 'failed', { note: msg, finishedAt: Date.now() });
    }
    throw err;
  }

  onLog?.('info', 'print', 'Print job accepted', `${pages.length} page(s) @ ${sentDpi} DPI`);
  if (activeJob && onUpdateJobStatus) {
    onUpdateJobStatus(activeJob.id, 'sent', {
      finishedAt: Date.now(),
      note: `Sent via ${transportKind} (${sentW}×${sentH} dots · ${sentDpi} DPI · D${scene.density})`,
      widthDots: sentW,
      heightDots: sentH,
      dpi: sentDpi,
      pages: pages.length,
      totalBytes,
    });
  } else {
    onLogJob({
      ...startedPayload,
      status: 'sent',
      finishedAt: Date.now(),
      note: `Sent via ${transportKind} (${sentW}×${sentH} dots · ${sentDpi} DPI · D${scene.density})`,
    });
  }
  onToast(
    `Sent ${splitEnabled ? `${pages.length} split strip${pages.length === 1 ? '' : 's'}` : `${copies} label(s)`} @ ${sentDpi} DPI (${sentW}×${sentH} dots)`
  );
  return 'sent';
}
