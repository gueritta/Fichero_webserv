import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { CounterElement, DitherMode, LabelScene, PrinterStatus } from '../types/studio';
import { makeThumbnailDataUrl } from '../engine/thermalEngine';
import type {
  PacketTelemetry,
  StudioLogLevel,
  StudioLogSource,
} from '../utils/studioLog';
import type { PrintPreset } from '../utils/printPresets';
import { computeSplitPlan } from '../utils/printSplitPdf';
import {
  exportPrintToGsV0,
  exportPrintToPdf,
  exportPrintToPngOrZip,
  sendPrintToBridgeOrQueue,
  type PrintJobLogPayload,
} from '../utils/printExport';
import { usePrintPreviewRenderer } from '../hooks/usePrintPreviewRenderer';
import { usePrintPresets } from '../hooks/usePrintPresets';
import { PrintReviewHeader } from './print-review/PrintReviewHeader';
import { PrintReviewPreviewPane } from './print-review/PrintReviewPreviewPane';
import { PrintReviewQualityPanel } from './print-review/PrintReviewQualityPanel';
import { PrintSplitSection } from './print-review/PrintSplitSection';

interface PrintReviewModalProps {
  open: boolean;
  scene: LabelScene;
  printer: PrinterStatus;
  initialMode?: 'label' | 'divide';
  onClose: () => void;
  onUpdateQuality: (patch: { density?: number; speed?: number; dither?: DitherMode }) => void;
  onLogJob: (job: PrintJobLogPayload) => void;
  onLog?: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  onTelemetry?: (t: PacketTelemetry) => void;
  onToast: (msg: string) => void;
}

export const PrintReviewModal: React.FC<PrintReviewModalProps> = ({
  open,
  scene,
  printer,
  initialMode = 'label',
  onClose,
  onUpdateQuality,
  onLogJob,
  onLog,
  onTelemetry,
  onToast,
}) => {
  const [copies, setCopies] = useState(1);
  const [previewCopyIdx, setPreviewCopyIdx] = useState(0);
  const [splitEnabled, setSplitEnabled] = useState(initialMode === 'divide');
  const [splitCount, setSplitCount] = useState(2);
  const [pageWidthMm, setPageWidthMm] = useState(scene.label.w || 50);
  const [actionBusy, setActionBusy] = useState(false);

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
      setPageWidthMm((prev) => (prev >= 10 && prev <= 120 ? prev : scene.label.w || 50));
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

  if (!open) return null;

  const busy = rendering || actionBusy;
  const totalPrintPages = splitEnabled ? splitPlan.splitCount * copies : copies;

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
      onLogJob,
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
      await sendPrintToBridgeOrQueue(ctx);
      onClose();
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
        dims={dims}
        disabled={busy || !nativeCanvas}
        printerConnected={printer.connected}
        splitStripCount={splitStrips.length}
        totalPrintPages={totalPrintPages}
        copies={copies}
        hasCounter={Boolean(counterEl)}
        presets={presets}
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
          labelSizeMm={{ w: scene.label.w, h: scene.label.h }}
          counterEl={counterEl}
          copies={copies}
          previewCopyIdx={previewCopyIdx}
          serialNumber={printer.serial}
          onChangePreviewCopyIdx={setPreviewCopyIdx}
        />

        <aside className="w-full md:w-[300px] lg:w-[310px] shrink-0 border-t md:border-t-0 md:border-l border-[#292c34] bg-[#17181c] p-4 flex flex-col gap-3.5 md:overflow-y-auto">
          <PrintReviewQualityPanel
            printer={printer}
            copies={copies}
            density={scene.density}
            speed={scene.speed}
            onChangeCopies={(n) => {
              setCopies(n);
              if (previewCopyIdx >= n) setPreviewCopyIdx(n - 1);
            }}
            onUpdateQuality={onUpdateQuality}
          />

          <PrintSplitSection
            enabled={splitEnabled}
            splitCount={Math.max(2, splitCount)}
            pageWidthMm={pageWidthMm}
            copies={copies}
            plan={splitPlan}
            downscaled={downscaled}
            onToggleEnabled={handleToggleSplit}
            onChangeSplitCount={handleChangeSplitCount}
            onChangePageWidthMm={setPageWidthMm}
          />
        </aside>
      </div>
    </div>
  );
};
