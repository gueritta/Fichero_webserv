import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DOTS_PER_MM, MAX_BORDERLESS_MM, MAX_WIDTH_DOTS, MAX_WIDTH_MM, type CounterElement, type DitherMode, type LabelScene, type PrinterStatus, type PrintJob, type RollTrackerState, type SheetPreset } from '../types/studio';
import type { HeadWidths } from '../utils/printerClient';
import { makeThumbnailDataUrl } from '../engine/thermalEngine';
import type {
  PacketTelemetry,
  StudioLogLevel,
  StudioLogSource,
} from '../utils/studioLog';
import type { PrintPreset } from '../utils/printPresets';
import { computeExportPixelInfo, computeSplitPlan } from '../utils/printSplitPdf';
import {
  exportPrintToGsV0,
  exportPrintToPdf,
  exportPrintToPngOrZip,
  sendPrintToBridgeOrQueue,
  type PrintJobLogPayload,
} from '../utils/printExport';
import { usePrintPreviewRenderer } from '../hooks/usePrintPreviewRenderer';
import { usePrintPresets } from '../hooks/usePrintPresets';
import { computeSingleJobLengthMm } from '../utils/rollTracker';
import { loadExportDpi, saveExportDpi } from '../utils/storage';
import { PrintReviewHeader } from './print-review/PrintReviewHeader';
import { PrintReviewPreviewPane } from './print-review/PrintReviewPreviewPane';
import { PrintSettingsSidebar } from './print-review/PrintSettingsSidebar';

interface PrintReviewModalProps {
  open: boolean;
  scene: LabelScene;
  printer: PrinterStatus;
  initialMode?: 'label' | 'divide';
  rollTracker: RollTrackerState;
  sheetPresets: SheetPreset[];
  headWidths?: HeadWidths | null;
  onUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  onTrimHeight: () => void;
  onApplySheetPreset: (preset: SheetPreset) => void;
  onSaveSheetPreset: (name: string) => void;
  onDeleteSheetPreset: (id: string) => void;
  onSelectRollPreset: (preset: SheetPreset) => void;
  onToggleRollResetOnApply: (checked: boolean) => void;
  onManualResetRoll: () => void;
  onChangeRollTotalLengthM: (meters: number) => void;
  onConsumeRollLength: (lengthMm: number) => void;
  onClose: () => void;
  onUpdateQuality: (patch: { density?: number; speed?: number; dither?: DitherMode }) => void;
  onLogJob: (job: PrintJobLogPayload) => PrintJob | void;
  onUpdateJobStatus?: (
    id: string,
    status: PrintJob['status'],
    patch?: Partial<Pick<PrintJob, 'note' | 'finishedAt' | 'widthDots' | 'heightDots' | 'dpi' | 'pages' | 'totalBytes'>>
  ) => void;
  onSwitchToMonitor?: () => void;
  onLog?: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  onTelemetry?: (t: PacketTelemetry) => void;
  onToast: (msg: string) => void;
}

export const PrintReviewModal: React.FC<PrintReviewModalProps> = ({
  open,
  scene,
  printer,
  initialMode = 'label',
  rollTracker,
  sheetPresets,
  headWidths = null,
  onUpdateScene,
  onTrimHeight,
  onApplySheetPreset,
  onSaveSheetPreset,
  onDeleteSheetPreset,
  onSelectRollPreset,
  onToggleRollResetOnApply,
  onManualResetRoll,
  onChangeRollTotalLengthM,
  onConsumeRollLength,
  onClose,
  onUpdateQuality,
  onLogJob,
  onUpdateJobStatus,
  onSwitchToMonitor,
  onLog,
  onTelemetry,
  onToast,
}) => {
  const [copies, setCopies] = useState(1);
  const [previewCopyIdx, setPreviewCopyIdx] = useState(0);
  const [splitEnabled, setSplitEnabled] = useState(initialMode === 'divide');
  const [splitCount, setSplitCount] = useState(2);
  const [pageWidthMm, setPageWidthMm] = useState(scene.label.w || 50);
  const [exportDpi, setExportDpi] = useState<number>(() => loadExportDpi());
  const [actionBusy, setActionBusy] = useState(false);

  const handleChangeExportDpi = useCallback((dpi: number) => {
    const safe = Math.max(100, Math.min(2400, Math.round(dpi) || 600));
    setExportDpi(safe);
    saveExportDpi(safe);
  }, []);

  const counterEl = useMemo(
    () =>
      scene.elements.find((e): e is CounterElement => e.type === 'counter') || null,
    [scene.elements]
  );

  const effectiveSplitCount = splitEnabled ? Math.max(2, splitCount) : 1;

  const splitPlan = useMemo(
    () => computeSplitPlan(scene.label.w, scene.label.h, effectiveSplitCount, pageWidthMm, copies),
    [scene.label.w, scene.label.h, effectiveSplitCount, pageWidthMm, copies]
  );

  useEffect(() => {
    if (open) {
      const startSplit = initialMode === 'divide';
      setSplitEnabled(startSplit);
      if (startSplit) setSplitCount((prev) => Math.max(2, prev));
      setPreviewCopyIdx(0);
      setPageWidthMm((prev) => (prev >= 10 && prev <= MAX_WIDTH_MM ? prev : scene.label.w || 50));
    }
  }, [open, initialMode, scene.label.w]);

  const handleToggleSplit = useCallback((enabled: boolean) => {
    setSplitEnabled(enabled);
    if (enabled) {
      setSplitCount((prev) => Math.max(2, prev));
    }
  }, []);

  const handleChangeSplitCount = useCallback((count: number) => {
    const clamped = Math.max(2, Math.min(24, Math.round(count) || 2));
    setSplitCount(clamped);
  }, []);

  const {
    rendering,
    downscaled,
    previewDataUrl,
    nativeCanvas,
    splitStrips,
    stripPreviews,
    copyPreviewUrls,
    dims,
  } = usePrintPreviewRenderer({
    open,
    scene,
    splitEnabled,
    splitPlan,
    previewCopyIdx,
    copies,
    serialNumber: printer.serial,
    onLog,
    onTelemetry,
    onToast,
  });

  const applyPresetSettings = useCallback(
    (preset: PrintPreset) => {
      setCopies(preset.copies);
      setPreviewCopyIdx(0);
      setSplitEnabled(preset.split.enabled);
      setSplitCount(preset.split.enabled ? Math.max(2, preset.split.count) : Math.max(2, preset.split.count || 2));
      setPageWidthMm(preset.split.pageWidthMm);
      onUpdateQuality({
        density: preset.density,
        speed: preset.speed,
        dither: preset.dither,
      });
    },
    [onUpdateQuality]
  );

  const {
    presets,
    handleSavePreset,
    handleExportPreset,
    handleImportPresetFile,
    handleApplyPreset,
    handleDeletePreset,
  } = usePrintPresets({ open, onApplySettings: applyPresetSettings, onToast });

  const nativePrintInfo = useMemo(
    () =>
      computeExportPixelInfo(
        splitEnabled ? splitPlan.pageWidthMm : scene.label.w,
        splitEnabled ? splitPlan.stripHeightMm : scene.label.h,
        Math.round(DOTS_PER_MM * 25.4)
      ),
    [splitEnabled, splitPlan.pageWidthMm, splitPlan.stripHeightMm, scene.label.w, scene.label.h]
  );

  const headerDims = useMemo(() => {
    if (scene.borderless && !splitEnabled && dims.w > 0 && dims.h > 0) {
      return dims;
    }
    const rawW = nativePrintInfo.widthPx;
    const rawH = nativePrintInfo.heightPx;
    const targetW =
      scene.borderless && !splitEnabled
        ? MAX_WIDTH_DOTS
        : Math.min(MAX_WIDTH_DOTS, rawW);
    const targetH =
      rawW > 0 && targetW !== rawW
        ? Math.max(16, Math.round(rawH * (targetW / rawW)))
        : rawH;
    const wBytes = Math.ceil(targetW / 8);
    return {
      w: targetW,
      h: targetH,
      wBytes,
      gsBytes: 8 + wBytes * targetH,
    };
  }, [dims, nativePrintInfo, scene.borderless, splitEnabled]);

  const previewLabelSizeMm = useMemo(() => {
    if (scene.borderless && !splitEnabled && dims.w > 0 && dims.h > 0) {
      return {
        w: MAX_BORDERLESS_MM,
        h: Math.max(1, Number((MAX_BORDERLESS_MM * (dims.h / Math.max(1, dims.w))).toFixed(1))),
      };
    }
    return { w: scene.label.w, h: scene.label.h };
  }, [scene.borderless, splitEnabled, dims.w, dims.h, scene.label.w, scene.label.h]);

  if (!open) return null;

  const busy = rendering || actionBusy;
  const totalPrintPages = splitEnabled ? splitPlan.splitCount * copies : copies;
  const requiredLengthMm = computeSingleJobLengthMm(scene, copies, splitEnabled, splitPlan);

  const buildExportCtx = () => {
    if (!nativeCanvas) return null;
    return {
      scene,
      printer,
      copies,
      previewCopyIdx,
      splitEnabled,
      splitPlan,
      splitStrips,
      nativeCanvas,
      dims,
      hasCounter: Boolean(counterEl),
      exportDpi,
      maxHeadWidthDots: headWidths?.default,
      onLogJob,
      onDispatchStart: onLogJob,
      onUpdateJobStatus,
      onLog,
      onToast,
    };
  };

  const handleDownloadPdf = async () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    try {
      setActionBusy(true);
      await exportPrintToPdf(ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onLog?.('error', 'print', 'PDF export failed', msg);
      onToast(`PDF export failed: ${msg}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    await exportPrintToPngOrZip(ctx);
  };

  const handleDownloadGsV0 = async () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    await exportPrintToGsV0(ctx);
  };

  const handleSendToBridge = async () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    try {
      setActionBusy(true);
      // Immediately switch to Live Monitor when Print is pressed
      if (onSwitchToMonitor) {
        onSwitchToMonitor();
      }
      const outcome = await sendPrintToBridgeOrQueue(ctx);
      if (outcome === 'sent') {
        onConsumeRollLength(requiredLengthMm);
      }
      if (!onSwitchToMonitor) {
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onLog?.('error', 'print', 'Print send failed', msg);
      onLogJob({
        copies,
        mode: splitEnabled ? 'divide' : 'single',
        status: 'failed',
        widthDots: dims.w,
        heightDots: dims.h,
        note: msg,
        thumbUrl: nativeCanvas ? makeThumbnailDataUrl(nativeCanvas) : undefined,
      });
      onToast(`Print send failed: ${msg}`);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Print Review"
      className="fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col bg-[#141519] overflow-hidden pb-safe"
    >
      <PrintReviewHeader
        splitEnabled={splitEnabled}
        splitCount={splitCount}
        splitPlan={splitPlan}
        dims={headerDims}
        disabled={busy || !nativeCanvas}
        printer={printer}
        splitStripCount={splitStrips.length}
        totalPrintPages={totalPrintPages}
        copies={copies}
        hasCounter={Boolean(counterEl)}
        presets={presets}
        onChangeCopies={(n) => {
          setCopies(n);
          if (previewCopyIdx >= n) setPreviewCopyIdx(n - 1);
        }}
        onToggleSplit={handleToggleSplit}
        onChangeSplitCount={handleChangeSplitCount}
        onSendToBridge={handleSendToBridge}
        onDownloadPdf={handleDownloadPdf}
        onDownloadPng={handleDownloadPng}
        onDownloadGsV0={handleDownloadGsV0}
        onSavePreset={(name) =>
          handleSavePreset(name, {
            copies,
            density: scene.density,
            speed: scene.speed,
            dither: scene.dither,
            split: {
              enabled: splitEnabled,
              count: splitEnabled ? Math.max(2, splitCount) : Math.max(2, splitCount),
              pageWidthMm,
            },
          })
        }
        onExportPreset={handleExportPreset}
        onImportPresetFile={handleImportPresetFile}
        onApplyPreset={handleApplyPreset}
        onDeletePreset={handleDeletePreset}
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        <PrintReviewPreviewPane
          busy={busy}
          previewDataUrl={previewDataUrl}
          splitEnabled={splitEnabled}
          splitPlan={splitPlan}
          stripPreviews={stripPreviews}
          copyPreviewUrls={copyPreviewUrls}
          labelSizeMm={previewLabelSizeMm}
          renderedDots={scene.borderless && !splitEnabled && dims.w > 0 ? { w: dims.w, h: dims.h } : undefined}
          counterEl={counterEl}
          copies={copies}
          previewCopyIdx={previewCopyIdx}
          serialNumber={printer.serial}
          onChangePreviewCopyIdx={setPreviewCopyIdx}
        />

        <PrintSettingsSidebar
          scene={scene}
          copies={copies}
          requiredLengthMm={requiredLengthMm}
          rollTracker={rollTracker}
          sheetPresets={sheetPresets}
          headWidths={headWidths}
          renderedDims={dims}
          splitEnabled={splitEnabled}
          splitCount={Math.max(2, splitCount)}
          pageWidthMm={pageWidthMm}
          splitPlan={splitPlan}
          downscaled={downscaled}
          exportDpi={exportDpi}
          onChangeExportDpi={handleChangeExportDpi}
          onUpdateQuality={onUpdateQuality}
          onUpdateScene={onUpdateScene}
          onTrimHeight={onTrimHeight}
          onApplySheetPreset={onApplySheetPreset}
          onSaveSheetPreset={onSaveSheetPreset}
          onDeleteSheetPreset={onDeleteSheetPreset}
          onSelectRollPreset={onSelectRollPreset}
          onToggleRollResetOnApply={onToggleRollResetOnApply}
          onManualResetRoll={onManualResetRoll}
          onChangeRollTotalLengthM={onChangeRollTotalLengthM}
          onToggleSplitEnabled={handleToggleSplit}
          onChangeSplitCount={handleChangeSplitCount}
          onChangePageWidthMm={setPageWidthMm}
        />
      </div>
    </div>
  );
};
