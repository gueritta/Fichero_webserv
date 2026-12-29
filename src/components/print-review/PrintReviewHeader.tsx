import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Binary,
  Bookmark,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Minus,
  Package,
  Plus,
  Printer,
  X,
} from 'lucide-react';
import type { PrinterStatus } from '../../types/studio';
import type { PrintPreset } from '../../utils/printPresets';
import type { SplitPlan } from '../../utils/printSplitPdf';
import { AnchoredPopover } from '../shell/AnchoredPopover';
import { COPIES_RANGE } from './printReviewConfig';
import { PrintPresetsSection } from './PrintPresetsSection';

export interface PrintReviewHeaderProps {
  splitEnabled: boolean;
  splitCount: number;
  splitPlan: SplitPlan;
  dims: { w: number; h: number; gsBytes: number; wBytes: number };
  disabled: boolean;
  printer: PrinterStatus;
  splitStripCount: number;
  totalPrintPages: number;
  copies: number;
  hasCounter: boolean;
  presets: PrintPreset[];
  onChangeCopies: (copies: number) => void;
  onToggleSplit: (enabled: boolean) => void;
  onChangeSplitCount: (count: number) => void;
  onSendToBridge: () => void;
  onDownloadPdf: () => void;
  onDownloadPng: () => void;
  onDownloadGsV0: () => void;
  onSavePreset: (name: string) => void;
  onExportPreset: (preset: PrintPreset) => void;
  onImportPresetFile: (file: File) => void;
  onApplyPreset: (preset: PrintPreset) => void;
  onDeletePreset: (id: string) => void;
  onClose: () => void;
}

const clampSplitCount = (n: number) => Math.max(2, Math.min(24, Math.round(n) || 2));

export const PrintReviewHeader: React.FC<PrintReviewHeaderProps> = ({
  splitEnabled,
  splitCount,
  splitPlan,
  dims,
  disabled,
  printer,
  splitStripCount,
  totalPrintPages,
  copies,
  hasCounter,
  presets,
  onChangeCopies,
  onToggleSplit,
  onChangeSplitCount,
  onSendToBridge,
  onDownloadPdf,
  onDownloadPng,
  onDownloadGsV0,
  onSavePreset,
  onExportPreset,
  onImportPresetFile,
  onApplyPreset,
  onDeletePreset,
  onClose,
}) => {
  const [countDraft, setCountDraft] = useState(String(Math.max(2, splitCount)));
  const [copiesDraft, setCopiesDraft] = useState(String(copies));
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const presetsRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCountDraft(String(Math.max(2, splitCount)));
  }, [splitCount]);

  useEffect(() => {
    setCopiesDraft(String(copies));
  }, [copies]);

  const clampCopies = (n: number) =>
    Math.max(COPIES_RANGE.min, Math.min(COPIES_RANGE.max, Math.round(n) || 1));

  const commitCopies = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setCopiesDraft(String(copies));
      return;
    }
    const next = clampCopies(parsed);
    setCopiesDraft(String(next));
    onChangeCopies(next);
  };

  const stepCopies = (delta: number) => {
    const next = clampCopies(copies + delta);
    setCopiesDraft(String(next));
    onChangeCopies(next);
  };

  const commitCount = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setCountDraft(String(Math.max(2, splitCount)));
      return;
    }
    const next = clampSplitCount(parsed);
    setCountDraft(String(next));
    onChangeSplitCount(next);
  };

  const stepSplit = (delta: number) => {
    const next = clampSplitCount(Math.max(2, splitCount) + delta);
    onChangeSplitCount(next);
  };

  const printerConnected = printer.connected;
  const isLowBattery =
    printer.connected &&
    printer.batteryPct !== null &&
    printer.batteryPct <= printer.lowBatteryThreshold;

  const printerTitle = !printer.connected
    ? 'Printer bridge offline — stage in queue, or export full-res PDF, PNG, or GS v 0.'
    : isLowBattery
    ? `Low battery (${printer.batteryPct}%) — charge before printing multi-copy or split runs.`
    : `Connected · Battery ${printer.batteryPct ?? '—'}% · SN ${printer.serial || '—'}`;

  const printLabel = printerConnected
    ? splitEnabled
      ? `Print (${totalPrintPages})`
      : copies > 1
      ? `Print (${copies})`
      : 'Print'
    : 'Stage';

  const pngLabel =
    splitEnabled || (hasCounter && copies > 1)
      ? splitEnabled
        ? `Download ${splitStripCount} Strips ZIP`
        : `Download ${copies} Labels ZIP`
      : 'Download 1-bit PNG';

  const gsLabel = splitEnabled ? 'Download GS v 0 Strips (.zip)' : 'Download GS v 0 (.bin)';

  const pdfTitle = splitEnabled
    ? `Print to PDF (${splitPlan.splitCount} strips)`
    : hasCounter && copies > 1
    ? `Print to PDF (${copies} pages)`
    : 'Print to PDF';

  return (
    <header className="shrink-0 px-2 sm:px-4 py-2 border-b border-[#292c34] bg-[#141519] flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-w-0 relative z-30">
      {/* Title, dimensions & printer status */}
      <div className="hidden md:flex items-center gap-2.5 min-w-0 flex-1 pr-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#eceef2] truncate leading-tight">
            {splitEnabled ? `Print Review — ${splitPlan.splitCount}× Split` : 'Print Review'}
          </h2>
          <p className="text-[10.5px] text-[#98a0ae] font-mono tabular-nums truncate">
            {splitEnabled
              ? `${splitPlan.pageWidthMm.toFixed(1)}×${splitPlan.stripHeightMm.toFixed(1)} mm/strip · Roll ${splitPlan.totalRollM.toFixed(2)} m`
              : `${dims.w}×${dims.h} dots · ${dims.wBytes} B/row · ${(dims.gsBytes / 1024).toFixed(1)} KB`}
          </p>
        </div>

        {/* Printer status indicator (moved from Printer & Job section) */}
        <div
          title={printerTitle}
          className={`shrink-0 px-2 py-1 rounded-md border text-[10.5px] font-medium flex items-center gap-1.5 whitespace-nowrap ${
            !printer.connected
              ? 'bg-[#231d19] border-[#5a3926] text-[#f0c7a8]'
              : isLowBattery
              ? 'bg-[#2a1c1c] border-[#6e3333] text-[#f5b7b7]'
              : 'bg-[#17211b] border-[#274634] text-[#9ee0b8]'
          }`}
        >
          {!printer.connected ? (
            <>
              <AlertTriangle className="w-3 h-3 shrink-0 text-[#e85d2a]" />
              <span className="hidden lg:inline">Offline</span>
            </>
          ) : isLowBattery ? (
            <>
              <AlertTriangle className="w-3 h-3 shrink-0 text-red-400" />
              <span className="font-mono tabular-nums">Low {printer.batteryPct}%</span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="hidden xl:inline font-mono tabular-nums">
                {printer.batteryPct ?? '—'}%{printer.serial ? ` · ${printer.serial}` : ''}
              </span>
              <span className="xl:hidden font-mono tabular-nums">
                {printer.batteryPct ?? '—'}%
              </span>
            </>
          )}
        </div>
      </div>

      {/* Controls & actions — strictly single line */}
      <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
        {/* Compact mobile printer warning dot/icon */}
        <span
          title={printerTitle}
          aria-label={printerTitle}
          className={`md:hidden w-7 h-7 rounded-lg border inline-flex items-center justify-center shrink-0 ${
            !printer.connected
              ? 'bg-[#231d19] border-[#5a3926] text-[#e85d2a]'
              : isLowBattery
              ? 'bg-[#2a1c1c] border-[#6e3333] text-red-400'
              : 'bg-[#17211b] border-[#274634]'
          }`}
        >
          {!printer.connected || isLowBattery ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          )}
        </span>

        {/* Copies stepper (moved from Printer & Job section) */}
        <div
          className="flex flex-nowrap items-center h-[32px] px-0.5 rounded-lg bg-[#0e0f12] border border-[#292c34] shrink-0"
          title={`Copies (${COPIES_RANGE.min}–${COPIES_RANGE.max})`}
        >
          <span className="hidden xl:inline-flex items-center gap-1 pl-1.5 pr-1 text-[10.5px] text-[#98a0ae] select-none">
            <Copy className="w-3 h-3 shrink-0" />
            <span>Copies</span>
          </span>
          <button
            type="button"
            onClick={() => stepCopies(-1)}
            disabled={copies <= COPIES_RANGE.min}
            aria-label="Decrease copies"
            title="Decrease copies"
            className="w-6 h-7 flex items-center justify-center rounded text-[#c5cbd6] hover:text-white hover:bg-[#2a2e38] disabled:opacity-35 transition-colors"
          >
            <Minus className="w-3 h-3" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={COPIES_RANGE.min}
            max={COPIES_RANGE.max}
            step={1}
            aria-label="Copies"
            value={copiesDraft}
            onChange={(e) => {
              const val = e.target.value;
              setCopiesDraft(val);
              const parsed = Number(val);
              if (
                val !== '' &&
                Number.isFinite(parsed) &&
                parsed >= COPIES_RANGE.min &&
                parsed <= COPIES_RANGE.max
              ) {
                onChangeCopies(Math.round(parsed));
              }
            }}
            onBlur={(e) => commitCopies(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitCopies(copiesDraft);
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            className="w-7 sm:w-8 h-7 bg-transparent text-center font-mono text-[11.5px] font-semibold tabular-nums text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => stepCopies(1)}
            disabled={copies >= COPIES_RANGE.max}
            aria-label="Increase copies"
            title="Increase copies"
            className="w-6 h-7 flex items-center justify-center rounded text-[#c5cbd6] hover:text-white hover:bg-[#2a2e38] disabled:opacity-35 transition-colors"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Single / Split switcher — count stepper is masked unless Split is active (min 2) */}
        <div className="flex flex-nowrap items-center p-0.5 rounded-lg bg-[#0e0f12] border border-[#292c34] gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSplit(false)}
            className={`min-h-[30px] px-2 sm:px-2.5 rounded-md text-[11px] sm:text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              !splitEnabled ? 'bg-[#262932] text-white' : 'text-[#98a0ae] hover:text-white'
            }`}
          >
            Single
          </button>

          <div
            className={`flex flex-nowrap items-center rounded-md transition-colors shrink-0 ${
              splitEnabled ? 'bg-[#e85d2a]/15 ring-1 ring-[#e85d2a]/60' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => onToggleSplit(true)}
              className={`min-h-[30px] px-2 sm:px-2.5 rounded-md text-[11px] sm:text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                splitEnabled ? 'text-[#ffd8be] pr-1' : 'text-[#98a0ae] hover:text-white'
              }`}
            >
              Split
            </button>

            {splitEnabled && (
              <div className="flex flex-nowrap items-center pr-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepSplit(-1)}
                  disabled={splitCount <= 2}
                  aria-label="Decrease split count"
                  title="Decrease splits (min 2)"
                  className="w-6 h-7 flex items-center justify-center rounded text-[#c5cbd6] hover:text-white hover:bg-[#2a2e38] disabled:opacity-35 transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={24}
                  step={1}
                  aria-label="Number of splits"
                  value={countDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCountDraft(val);
                    const parsed = Number(val);
                    if (val !== '' && Number.isFinite(parsed) && parsed >= 2 && parsed <= 24) {
                      onChangeSplitCount(Math.round(parsed));
                    }
                  }}
                  onBlur={(e) => commitCount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitCount(countDraft);
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className="w-8 h-7 bg-transparent text-center font-mono text-[12px] font-semibold tabular-nums text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => stepSplit(1)}
                  disabled={splitCount >= 24}
                  aria-label="Increase split count"
                  title="Increase splits (max 24)"
                  className="w-6 h-7 flex items-center justify-center rounded text-[#c5cbd6] hover:text-white hover:bg-[#2a2e38] disabled:opacity-35 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="hidden sm:block w-px h-5 bg-[#292c34]" aria-hidden="true" />

        {/* Presets popover (Save / Import / Apply / Export / Delete) */}
        <div ref={presetsRef} className="relative shrink-0">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={presetsOpen}
            onClick={() => {
              setExportOpen(false);
              setPresetsOpen((v) => !v);
            }}
            title="Save, import, or apply print presets"
            aria-label="Print presets"
            className={`min-h-[32px] px-2 sm:px-2.5 rounded-lg border text-[11.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              presetsOpen
                ? 'bg-[#262932] border-[#454b5a] text-white'
                : 'bg-[#1c1e24] hover:bg-[#262932] border-[#2f333d] text-[#d5d9e2]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
            <span className="hidden lg:inline">Presets</span>
            {presets.length > 0 && (
              <span className="hidden sm:inline font-mono text-[10px] text-[#98a0ae] tabular-nums">
                {presets.length}
              </span>
            )}
          </button>

          <AnchoredPopover
            open={presetsOpen}
            onClose={() => setPresetsOpen(false)}
            containerRef={presetsRef}
            align="right"
            side="bottom"
            role="dialog"
            ariaLabel="Print presets"
            className="w-[290px] max-w-[calc(100vw-24px)] p-3"
          >
            <PrintPresetsSection
              compact
              presets={presets}
              onSavePreset={onSavePreset}
              onExportPreset={onExportPreset}
              onImportPresetFile={onImportPresetFile}
              onApplyPreset={(preset) => {
                onApplyPreset(preset);
                setPresetsOpen(false);
              }}
              onDeletePreset={onDeletePreset}
            />
          </AnchoredPopover>
        </div>

        {/* Export popover (PNG / ZIP / GS v 0) */}
        <div ref={exportRef} className="relative shrink-0">
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => {
              setPresetsOpen(false);
              setExportOpen((v) => !v);
            }}
            title="Download PNG, ZIP, or GS v 0 raster"
            aria-label="Export formats"
            className={`min-h-[32px] px-2 sm:px-2.5 rounded-lg border text-[11.5px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50 ${
              exportOpen
                ? 'bg-[#262932] border-[#454b5a] text-white'
                : 'bg-[#1c1e24] hover:bg-[#262932] border-[#2f333d] text-[#d5d9e2]'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-[#c5cbd6] shrink-0" />
            <span className="hidden lg:inline">Export</span>
            <ChevronDown className="hidden sm:inline w-3 h-3 text-[#98a0ae] shrink-0" />
          </button>

          <AnchoredPopover
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            containerRef={exportRef}
            align="right"
            side="bottom"
            role="menu"
            ariaLabel="Export formats"
            className="w-[248px] max-w-[calc(100vw-24px)] p-1.5"
          >
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setExportOpen(false);
                onDownloadPng();
              }}
              className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-[12px] font-medium text-[#eceef2] hover:bg-[#262932] disabled:opacity-50 text-left"
            >
              {splitEnabled || (hasCounter && copies > 1) ? (
                <Package className="w-4 h-4 text-[#e85d2a] shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-[#e85d2a] shrink-0" />
              )}
              <span className="truncate">{pngLabel}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setExportOpen(false);
                onDownloadGsV0();
              }}
              className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-[12px] font-medium text-[#d5d9e2] hover:bg-[#262932] disabled:opacity-50 text-left"
            >
              <Binary className="w-4 h-4 text-[#98a0ae] shrink-0" />
              <span className="truncate">{gsLabel}</span>
            </button>
          </AnchoredPopover>
        </div>

        {/* Direct Print to PDF button */}
        <button
          type="button"
          disabled={disabled}
          onClick={onDownloadPdf}
          title={pdfTitle}
          aria-label="Print to PDF"
          className="min-h-[32px] px-2 sm:px-2.5 rounded-lg bg-[#22252e] hover:bg-[#2d323e] border border-[#3a3f4d] text-white text-[11.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 shrink-0"
        >
          <FileText className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
          <span className="hidden sm:inline">PDF</span>
        </button>

        {/* Primary Print / Stage button */}
        <button
          type="button"
          disabled={disabled}
          onClick={onSendToBridge}
          title={printerConnected ? 'Send print job to printer' : 'Stage job in local queue'}
          aria-label={printLabel}
          className="min-h-[32px] px-2.5 sm:px-3 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 shrink-0"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{printLabel}</span>
        </button>
      </div>

      {/* Close cross glyph pinned at extreme right */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close print review"
        title="Close (Esc)"
        className="w-8 h-8 shrink-0 ml-auto md:ml-1 rounded-lg text-[#c5cbd6] hover:text-white hover:bg-[#262932] border border-transparent hover:border-[#343844] inline-flex items-center justify-center transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </header>
  );
};
