import React, { useRef } from 'react';
import {
  Ban,
  Bookmark,
  ClipboardCopy,
  ClipboardPaste,
  FileSpreadsheet,
  Grid,
  Layers,
  Library,
  ListOrdered,
  Lock,
  Plus,
  Printer,
  Terminal,
  Unlock,
  Wifi,
  X,
} from 'lucide-react';
import type { PrinterStatus, TopPanelTab } from '../../types/studio';
import { PRINT_LONG_PRESS_MS, type LeftRailTabId } from '../../constants/studioConfig';

export interface StudioTopBarProps {
  printer: PrinterStatus;
  terminalHasAlert: boolean;
  queuedCount: number;
  printInProgress: boolean;
  cancellingPrint: boolean;
  topPanelOpen: boolean;
  topPanelTab: TopPanelTab;
  leftRailTab: LeftRailTabId | null;
  clipboardCount: number;
  hasSelection: boolean;
  showGrid: boolean;
  lockDrag: boolean;
  elementCount: number;
  layersActive: boolean;
  onOpenPrinterModal: () => void;
  onToggleDevicePanel: (tab: TopPanelTab) => void;
  onCloseTopOrToggleInspector: () => void;
  onPrintAction: () => void;
  onAbortPrint: () => void;
  onToggleLeftRailTab: (tab: LeftRailTabId) => void;
  onCopySelected: () => void;
  onPaste: () => void;
  onToggleGrid: () => void;
  onToggleLockDrag: () => void;
  onToggleLayers: () => void;
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  printer,
  terminalHasAlert,
  queuedCount,
  printInProgress,
  cancellingPrint,
  topPanelOpen,
  topPanelTab,
  leftRailTab,
  clipboardCount,
  hasSelection,
  showGrid,
  lockDrag,
  elementCount,
  layersActive,
  onOpenPrinterModal,
  onToggleDevicePanel,
  onCloseTopOrToggleInspector,
  onPrintAction,
  onAbortPrint,
  onToggleLeftRailTab,
  onCopySelected,
  onPaste,
  onToggleGrid,
  onToggleLockDrag,
  onToggleLayers,
}) => {
  const printLongPressTimerRef = useRef<number | null>(null);
  const printLongPressTriggeredRef = useRef(false);

  const clearLongPress = () => {
    if (printLongPressTimerRef.current) {
      window.clearTimeout(printLongPressTimerRef.current);
      printLongPressTimerRef.current = null;
    }
  };

  return (
    <header className="fs-topbar shrink-0" aria-label="Barre supérieure Fichero Studio">
      <div className="fs-row-diag">
        <div className="fs-group">
          <button
            type="button"
            className="fs-pill"
            aria-pressed={printer.connected}
            onClick={onOpenPrinterModal}
            title={
              printer.connected
                ? `Printer connected${printer.batteryPct === null ? '' : ` · ${printer.batteryPct}% battery`} — click to open connection settings`
                : printer.lastError
                ? `Bridge error: ${printer.lastError}`
                : 'Printer offline — click to open connection settings'
            }
          >
            <span className="relative inline-flex items-center justify-center shrink-0">
              {printer.connected && !printer.lastError && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full ${
                    terminalHasAlert ? 'bg-amber-400/60' : 'bg-emerald-400/60'
                  } ${printInProgress ? '' : 'animate-ping'}`}
                />
              )}
              <span
                aria-hidden="true"
                className={`relative w-[7px] h-[7px] rounded-full transition-colors duration-300 ${
                  printer.connected
                    ? printInProgress
                      ? 'bg-amber-400 animate-pulse'
                      : printer.lastError
                      ? 'bg-red-400'
                      : terminalHasAlert
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-[#22c55e]'
                    : 'bg-[#6b7280]'
                }`}
              />
            </span>
            <span>{printer.connected ? 'Fichero ON' : 'Fichero'}</span>
          </button>
          <button
            type="button"
            className="fs-pill"
            onClick={onOpenPrinterModal}
            title="Network — connection settings"
          >
            <Wifi className="w-[14px] h-[14px]" />
            <span>Net</span>
          </button>
          <button
            type="button"
            className="fs-pill"
            onClick={onOpenPrinterModal}
            title="Battery — printer telemetry"
          >
            <span aria-hidden="true" className="fs-battery-glyph">
              <span className="fs-battery-body">
                <span
                  className="fs-battery-fill"
                  style={{ width: `${printer.connected && printer.batteryPct !== null ? printer.batteryPct : 0}%` }}
                />
              </span>
              <span className="fs-battery-nub" />
            </span>
            <span>Bat</span>
          </button>
          <button
            type="button"
            className="fs-pill"
            aria-pressed={topPanelOpen && topPanelTab === 'terminal'}
            onClick={() => onToggleDevicePanel('terminal')}
            title="Terminal — open the device panel"
          >
            <Terminal className="w-[14px] h-[14px]" />
            <span>Term</span>
          </button>
          <button
            type="button"
            className="fs-pill"
            aria-pressed={topPanelOpen && topPanelTab === 'queue'}
            onClick={() => onToggleDevicePanel('queue')}
            title={`Queue${queuedCount > 0 ? ` — ${queuedCount} waiting` : ''}`}
          >
            <ListOrdered className="w-[14px] h-[14px]" />
            <span>Queue</span>
            {queuedCount > 0 && (
              <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e85d2a] text-white text-[9px] font-bold leading-none inline-flex items-center justify-center">
                {queuedCount}
              </span>
            )}
          </button>
        </div>

        <div className="fs-group">
          <button
            type="button"
            className="fs-icon-btn"
            aria-label="Fermer"
            title="Close the device panel"
            onClick={onCloseTopOrToggleInspector}
          >
            <X className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (printLongPressTriggeredRef.current) {
                printLongPressTriggeredRef.current = false;
                return;
              }
              if (printInProgress) {
                onAbortPrint();
                return;
              }
              onPrintAction();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              printLongPressTriggeredRef.current = false;
              printLongPressTimerRef.current = window.setTimeout(() => {
                printLongPressTimerRef.current = null;
                printLongPressTriggeredRef.current = true;
                onAbortPrint();
              }, PRINT_LONG_PRESS_MS);
            }}
            onPointerUp={clearLongPress}
            onPointerLeave={clearLongPress}
            onPointerCancel={clearLongPress}
            disabled={cancellingPrint}
            title={
              printInProgress
                ? 'Print in progress — long-press to abort'
                : 'Print — long-press to abort a running print'
            }
            aria-label="Print"
            className="fs-print-btn disabled:opacity-60"
          >
            {printInProgress ? (
              <Ban className="w-[14px] h-[14px]" />
            ) : (
              <Printer className="w-[14px] h-[14px]" />
            )}
            <span>{printInProgress ? 'Abort' : 'Print'}</span>
          </button>
        </div>
      </div>

      <div className="fs-row-tools shrink-0">
        <div className="fs-group">
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('sheet')}
            title="Sheet Setup & Presets"
            aria-label="Sheet Setup & Presets"
            aria-pressed={leftRailTab === 'sheet'}
            className={`fs-tool ${leftRailTab === 'sheet' ? 'is-active' : ''}`}
          >
            <FileSpreadsheet className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('add')}
            title="Add Element"
            aria-label="Add Element"
            aria-pressed={leftRailTab === 'add'}
            className={`fs-tool ${leftRailTab === 'add' ? 'is-active' : ''}`}
          >
            <Plus className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('catalogue')}
            title="Vendor catalogue (templates / fonts / stickers)"
            aria-label="Vendor catalogue"
            aria-pressed={leftRailTab === 'catalogue'}
            className={`fs-tool ${leftRailTab === 'catalogue' ? 'is-active' : ''}`}
          >
            <Library className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('snippets')}
            title={
              clipboardCount > 0
                ? `Snippets & Clipboard (${clipboardCount} in clipboard)`
                : 'Snippets & Clipboard'
            }
            aria-label="Snippets & Clipboard"
            aria-pressed={leftRailTab === 'snippets'}
            className={`fs-tool relative ${leftRailTab === 'snippets' ? 'is-active' : ''}`}
          >
            <Bookmark className="w-[14px] h-[14px]" />
            {clipboardCount > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-0.5 rounded-full text-[8px] font-mono font-bold flex items-center justify-center leading-none ${
                  leftRailTab === 'snippets' ? 'bg-white text-[#e85d2a]' : 'bg-[#e85d2a] text-white'
                }`}
              >
                {clipboardCount}
              </span>
            )}
          </button>

          <span className="fs-sep" aria-hidden="true" />

          <button
            type="button"
            title="Copy selected element (⌘C)"
            disabled={!hasSelection}
            onClick={onCopySelected}
            className="fs-tool disabled:opacity-35"
          >
            <ClipboardCopy className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            title="Paste from clipboard (⌘V)"
            onClick={onPaste}
            className="fs-tool"
          >
            <ClipboardPaste className="w-[14px] h-[14px]" />
          </button>

          <span className="fs-sep" aria-hidden="true" />

          <button
            type="button"
            title="Toggle 5 mm grid / guides"
            onClick={onToggleGrid}
            className={`fs-tool ${showGrid ? 'is-active' : ''}`}
          >
            <Grid className="w-[14px] h-[14px]" />
          </button>
          <button
            type="button"
            title="Lock element drag"
            onClick={onToggleLockDrag}
            className={`fs-tool ${lockDrag ? 'is-active' : ''}`}
          >
            {lockDrag ? <Lock className="w-[14px] h-[14px]" /> : <Unlock className="w-[14px] h-[14px]" />}
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleLayers}
          title="Calques — toggle the Layers panel"
          aria-label="Calques"
          className={`fs-tool fs-tool-layers ${layersActive ? 'is-active' : ''}`}
        >
          <Layers className="w-[14px] h-[14px]" />
          <span>{elementCount}</span>
        </button>
      </div>
    </header>
  );
};
