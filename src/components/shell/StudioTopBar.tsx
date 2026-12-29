import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  Bookmark,
  ChevronDown,
  ClipboardCopy,
  ClipboardPaste,
  Grid,
  History,
  Library,
  ListOrdered,
  ListPlus,
  Lock,
  Maximize2,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Printer,
  Redo2,
  Scan,
  Search,
  Settings,
  Terminal,
  Undo2,
  Unlock,
  Wifi,
  X,
} from 'lucide-react';
import type { PrinterStatus, TopPanelTab } from '../../types/studio';
import {
  FIT_LOCK_LONG_PRESS_MS,
  PRINT_LONG_PRESS_MS,
  type LeftRailTabId,
} from '../../constants/studioConfig';
import { AnchoredPopover } from './AnchoredPopover';

export interface StudioTopBarProps {
  printer: PrinterStatus;
  terminalHasAlert: boolean;
  queuedCount: number;
  printInProgress: boolean;
  cancellingPrint: boolean;
  hasActiveJob?: boolean;
  activeJobPaused?: boolean;
  debugMode?: boolean;
  deviceName?: string | null;
  topPanelOpen: boolean;
  topPanelTab: TopPanelTab;
  leftRailTab: LeftRailTabId | null;
  clipboardCount: number;
  hasSelection: boolean;
  showGrid: boolean;
  lockDrag: boolean;
  canUndo: boolean;
  canRedo: boolean;
  historyCount: number;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  fitLock: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToView: () => void;
  onFitToScreen: () => void;
  onToggleFitLock: () => void;
  onOpenPrinterModal: () => void;
  onToggleDevicePanel: (tab: TopPanelTab) => void;
  onOpenMonitorSubTab?: (subTab: 'overview' | 'link' | 'terminal' | 'queue') => void;
  onCloseTopOrToggleInspector: () => void;
  onPrintAction: () => void;
  onAbortPrint: () => void;
  onPauseResumeActiveJob?: () => void;
  onAddToQueue?: () => void;
  onToggleLeftRailTab: (tab: LeftRailTabId) => void;
  onCopySelected: () => void;
  onPaste: () => void;
  onToggleGrid: () => void;
  onToggleLockDrag: () => void;
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  printer,
  terminalHasAlert,
  queuedCount,
  printInProgress,
  cancellingPrint,
  hasActiveJob = false,
  activeJobPaused = false,
  debugMode = false,
  deviceName = null,
  topPanelOpen,
  topPanelTab,
  leftRailTab,
  clipboardCount,
  hasSelection,
  showGrid,
  lockDrag,
  canUndo,
  canRedo,
  historyCount,
  zoom,
  minZoom,
  maxZoom,
  fitLock,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onFitToView,
  onFitToScreen,
  onToggleFitLock,
  onOpenPrinterModal,
  onToggleDevicePanel,
  onOpenMonitorSubTab,
  onCloseTopOrToggleInspector,
  onPrintAction,
  onAbortPrint,
  onPauseResumeActiveJob,
  onAddToQueue,
  onToggleLeftRailTab,
  onCopySelected,
  onPaste,
  onToggleGrid,
  onToggleLockDrag,
}) => {
  const printLongPressTimerRef = useRef<number | null>(null);
  const printLongPressTriggeredRef = useRef(false);
  const fitLockTimerRef = useRef<number | null>(null);
  const statusContainerRef = useRef<HTMLDivElement | null>(null);
  const zoomMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsOverflowRef = useRef<HTMLDivElement | null>(null);

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [toolsOverflowOpen, setToolsOverflowOpen] = useState(false);

  const clearLongPress = () => {
    if (printLongPressTimerRef.current) {
      window.clearTimeout(printLongPressTimerRef.current);
      printLongPressTimerRef.current = null;
    }
  };

  const clearFitLockTimer = () => {
    if (fitLockTimerRef.current) {
      window.clearTimeout(fitLockTimerRef.current);
      fitLockTimerRef.current = null;
    }
  };

  const statusText = printer.connected
    ? printer.lastError
      ? 'Fichero Err'
      : 'Fichero ON'
    : 'Fichero';

  const statusDotClass = printer.connected
    ? printInProgress
      ? 'bg-amber-400 animate-pulse'
      : printer.lastError
      ? 'bg-red-400'
      : terminalHasAlert
      ? 'bg-amber-400 animate-pulse'
      : 'bg-[#22c55e]'
    : 'bg-[#6b7280]';

  const hasBatteryPct = printer.connected && printer.batteryPct !== null;
  const zoomPct = Math.round(zoom * 100);
  const resolvedDeviceName = (deviceName || printer.model || 'Fichero Device').trim();
  const monitorOpen =
    topPanelOpen && (topPanelTab === 'monitor' || topPanelTab === 'queue' || topPanelTab === 'terminal');

  return (
    <header className="fs-topbar shrink-0 relative z-40" aria-label="Barre supérieure Fichero Studio">
      {/* Row 1: Device Status & Print Action */}
      <div className="fs-row-diag">
        {/* Merged Printer & Device Status Dropdown */}
        <div className="fs-group min-w-0">
          <div ref={statusContainerRef} className="relative min-w-0 max-w-full">
            <button
              type="button"
              className={`fs-pill max-w-full ${statusMenuOpen ? 'bg-[#2c2f37]' : ''}`}
              aria-haspopup="menu"
              aria-expanded={statusMenuOpen}
              onClick={() => setStatusMenuOpen((v) => !v)}
              title={
                debugMode
                  ? 'Debug Mode ON — showing all menu items'
                  : printer.connected
                  ? `Printer connected${hasBatteryPct ? ` · ${printer.batteryPct}% battery` : ''} — open device menu`
                  : 'Printer offline — Connect or open Settings'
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
                  className={`relative w-[7px] h-[7px] rounded-full transition-colors duration-300 ${statusDotClass}`}
                />
              </span>
              <span className="truncate">{statusText}</span>
              {hasBatteryPct && (
                <>
                  <span aria-hidden="true" className="text-[#6c7280]">·</span>
                  <span aria-hidden="true" className="fs-battery-glyph hidden min-[380px]:inline-flex">
                    <span className="fs-battery-body">
                      <span
                        className="fs-battery-fill"
                        style={{ width: `${printer.batteryPct}%` }}
                      />
                    </span>
                    <span className="fs-battery-nub" />
                  </span>
                  <span className="font-mono tabular-nums text-[10.5px] text-[#cfd4de]">
                    {printer.batteryPct}%
                  </span>
                </>
              )}
              {queuedCount > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e85d2a] text-white text-[9px] font-mono tabular-nums font-bold leading-none inline-flex items-center justify-center shrink-0">
                  {queuedCount}
                </span>
              )}
              {terminalHasAlert && queuedCount === 0 && (
                <span
                  aria-label="Terminal alert"
                  className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0"
                />
              )}
              {debugMode && (
                <span className="ml-0.5 px-1 py-0.5 rounded bg-amber-400 text-[#111214] text-[8.5px] font-mono font-bold leading-none shrink-0">
                  DBG
                </span>
              )}
              <ChevronDown
                className={`w-[13px] h-[13px] text-[#98a0ae] shrink-0 transition-transform duration-150 ${
                  statusMenuOpen ? 'rotate-180 text-white' : ''
                }`}
              />
            </button>

            <AnchoredPopover
              open={statusMenuOpen}
              onClose={() => setStatusMenuOpen(false)}
              containerRef={statusContainerRef}
              align="left"
              side="bottom"
              role="menu"
              ariaLabel="Printer status and device panels"
              className="w-[272px] max-w-[calc(100vw-16px)] p-1.5"
            >
              {!printer.connected && !debugMode ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      onOpenPrinterModal();
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Wifi className="w-4 h-4 shrink-0 text-[#e85d2a]" />
                      <span className="text-[12.5px] font-medium truncate">Connect</span>
                    </span>
                    <span className="text-[11px] text-[#98a0ae] shrink-0">Network</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      onToggleDevicePanel('settings');
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                      topPanelOpen && topPanelTab === 'settings'
                        ? 'bg-[#e85d2a]/15 text-white'
                        : 'hover:bg-[#262932] text-[#eceef2]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Settings className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                      <span className="text-[12.5px] font-medium truncate">Settings</span>
                    </span>
                    <span className="text-[11px] text-[#98a0ae] shrink-0">
                      {topPanelOpen && topPanelTab === 'settings' ? 'Open' : 'Edit'}
                    </span>
                  </button>
                </>
              ) : (
                <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setStatusMenuOpen(false);
                  if (onOpenMonitorSubTab) {
                    onOpenMonitorSubTab('overview');
                  } else {
                    onToggleDevicePanel('monitor');
                  }
                }}
                className={`w-full min-h-[48px] px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                  monitorOpen
                    ? 'bg-[#e85d2a]/15 text-white'
                    : 'hover:bg-[#262932] text-[#eceef2]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Activity
                    className={`w-4 h-4 shrink-0 ${
                      hasActiveJob
                        ? activeJobPaused
                          ? 'text-amber-400'
                          : 'text-emerald-400 animate-pulse'
                        : 'text-emerald-400'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-medium font-mono truncate">
                      {resolvedDeviceName}
                    </span>
                    <span className="flex items-center gap-1.5 text-[10.5px] text-[#8e96a6]">
                      <span>{hasBatteryPct ? `${printer.batteryPct}%` : 'Connected'}</span>
                      {queuedCount > 0 && (
                        <span className="text-[#e85d2a] font-medium">· {queuedCount} queued</span>
                      )}
                      {terminalHasAlert && (
                        <span className="text-amber-400 font-medium">· Alert</span>
                      )}
                    </span>
                  </span>
                </span>
                <span
                  className={`text-[11px] font-mono shrink-0 ${
                    hasActiveJob
                      ? activeJobPaused
                        ? 'text-amber-300 font-medium'
                        : 'text-emerald-300 font-medium'
                      : printer.lastError
                      ? 'text-red-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {hasActiveJob
                    ? activeJobPaused
                      ? 'Paused'
                      : 'Printing'
                    : printer.lastError
                    ? 'Error'
                    : 'Online'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setStatusMenuOpen(false);
                  if (onOpenMonitorSubTab) {
                    onOpenMonitorSubTab('link');
                  } else {
                    onOpenPrinterModal();
                  }
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Wifi className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                  <span className="text-[12.5px] font-medium truncate">Network &amp; Connection</span>
                </span>
                <span className="text-[11px] text-[#98a0ae] shrink-0">Settings</span>
              </button>

              {debugMode && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      onOpenPrinterModal();
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Wifi className="w-4 h-4 shrink-0 text-amber-300" />
                      <span className="text-[12px] font-medium truncate">Connection Modal</span>
                    </span>
                    <span className="text-[9.5px] font-mono text-amber-300 shrink-0">DBG</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      if (onOpenMonitorSubTab) {
                        onOpenMonitorSubTab('queue');
                      } else {
                        onToggleDevicePanel('queue');
                      }
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <ListOrdered className="w-4 h-4 shrink-0 text-amber-300" />
                      <span className="text-[12px] font-medium truncate">Print Queue</span>
                    </span>
                    <span className="text-[9.5px] font-mono text-amber-300 shrink-0">DBG</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      if (onOpenMonitorSubTab) {
                        onOpenMonitorSubTab('terminal');
                      } else {
                        onToggleDevicePanel('terminal');
                      }
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Terminal className="w-4 h-4 shrink-0 text-amber-300" />
                      <span className="text-[12px] font-medium truncate">Terminal &amp; Packets</span>
                    </span>
                    <span className="text-[9.5px] font-mono text-amber-300 shrink-0">DBG</span>
                  </button>
                </>
              )}

              <div className="my-1 border-t border-[#292c34]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setStatusMenuOpen(false);
                  onToggleDevicePanel('history');
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                  topPanelOpen && topPanelTab === 'history'
                    ? 'bg-[#e85d2a]/15 text-white'
                    : 'hover:bg-[#262932] text-[#eceef2]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <History className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                  <span className="text-[12.5px] font-medium truncate">Snapshot History</span>
                </span>
                <span className="text-[11px] text-[#98a0ae] shrink-0">
                  {topPanelOpen && topPanelTab === 'history' ? 'Open' : 'View'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setStatusMenuOpen(false);
                  onToggleDevicePanel('settings');
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                  topPanelOpen && topPanelTab === 'settings'
                    ? 'bg-[#e85d2a]/15 text-white'
                    : 'hover:bg-[#262932] text-[#eceef2]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Settings className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                  <span className="text-[12.5px] font-medium truncate">Software Settings</span>
                </span>
                <span className="text-[11px] text-[#98a0ae] shrink-0">
                  {topPanelOpen && topPanelTab === 'settings' ? 'Open' : 'Edit'}
                </span>
              </button>
                </>
              )}
            </AnchoredPopover>
          </div>
        </div>

        <div className="fs-group">
          {(hasActiveJob || debugMode) && (
            <div
              role="group"
              aria-label="Active print controls"
              className="inline-flex flex-nowrap items-stretch rounded-lg overflow-hidden border border-[#2f3441] shadow-[0_1px_2px_rgba(0,0,0,0.4)] divide-x divide-[#0d0e11]/60"
            >
              <button
                type="button"
                onClick={onAddToQueue}
                title="Add current canvas to print queue"
                aria-label="Add to queue"
                className="h-[36px] w-[36px] inline-flex items-center justify-center bg-[#2563eb] hover:bg-[#3b82f6] active:bg-[#1d4ed8] text-white transition-colors shrink-0 cursor-pointer"
              >
                <ListPlus className="w-[16px] h-[16px]" />
              </button>

              <button
                type="button"
                onClick={onPauseResumeActiveJob}
                aria-pressed={activeJobPaused}
                title={
                  activeJobPaused
                    ? 'Paused — click to resume job'
                    : 'Pause active print job'
                }
                aria-label={activeJobPaused ? 'Resume print' : 'Pause print'}
                className={`h-[36px] w-[76px] sm:w-[86px] inline-flex items-center justify-center gap-1.5 text-[11.5px] sm:text-[12px] font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  activeJobPaused
                    ? 'fs-pause-blink'
                    : 'bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-[#111214]'
                }`}
              >
                {activeJobPaused ? (
                  <Play className="w-[14px] h-[14px] shrink-0 fill-current" />
                ) : (
                  <Pause className="w-[14px] h-[14px] shrink-0 fill-current" />
                )}
                <span>{activeJobPaused ? 'Resume' : 'Pause'}</span>
              </button>

              <button
                type="button"
                onClick={onAbortPrint}
                disabled={cancellingPrint}
                title="Abort active print job"
                aria-label="Abort print"
                className="h-[36px] w-[76px] sm:w-[86px] inline-flex items-center justify-center gap-1.5 bg-[#dc2626] hover:bg-[#ef4444] active:bg-[#b91c1c] disabled:opacity-60 text-white text-[11.5px] sm:text-[12px] font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer"
              >
                <Ban className="w-[14px] h-[14px] shrink-0" />
                <span>Abort</span>
              </button>
            </div>
          )}

          {(!hasActiveJob || debugMode) && (
            <div
              role="group"
              aria-label="Panel and print controls"
              className="inline-flex flex-nowrap items-stretch rounded-lg overflow-hidden border border-[#2f3441] shadow-[0_1px_2px_rgba(0,0,0,0.4)] divide-x divide-[#0d0e11]/60"
            >
              <button
                type="button"
                className="fs-icon-btn rounded-none!"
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
                  if (printInProgress && !debugMode) {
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
                className={`fs-print-btn rounded-none! disabled:opacity-60 ${
                  printInProgress && !debugMode ? 'bg-[#dc2626]! hover:bg-[#ef4444]!' : ''
                }`}
              >
                {printInProgress && !debugMode ? (
                  <Ban className="w-[14px] h-[14px]" />
                ) : (
                  <Printer className="w-[14px] h-[14px]" />
                )}
                <span>{printInProgress && !debugMode ? 'Abort' : 'Print'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Creation tools | Edit History (Undo/History/Redo) | Canvas & Zoom controls */}
      <div className="fs-row-tools shrink-0">
        {/* Left: Core creation tools */}
        <div className="flex flex-nowrap items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('add')}
            title="Add Element"
            aria-label="Add Element"
            aria-pressed={leftRailTab === 'add'}
            className={`fs-tool ${leftRailTab === 'add' ? 'is-active' : ''}`}
          >
            <Plus />
          </button>
          <button
            type="button"
            onClick={() => onToggleLeftRailTab('catalogue')}
            title="Vendor catalogue (templates / fonts / stickers)"
            aria-label="Vendor catalogue"
            aria-pressed={leftRailTab === 'catalogue'}
            className={`fs-tool ${leftRailTab === 'catalogue' ? 'is-active' : ''}`}
          >
            <Library />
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
            <Bookmark />
            {clipboardCount > 0 && (
              <span
                className={`absolute top-0.5 right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full text-[8px] font-mono tabular-nums font-bold flex items-center justify-center leading-none ${
                  leftRailTab === 'snippets' ? 'bg-white text-[#e85d2a]' : 'bg-[#e85d2a] text-white'
                }`}
              >
                {clipboardCount}
              </span>
            )}
          </button>
        </div>

        {/* Center: Visually distinct Edit History capsule (Undo | History | Redo) */}
        <div
          role="group"
          aria-label="Edit history controls"
          className="fs-history-group shrink-0 inline-flex flex-nowrap items-center h-[32px] sm:h-[34px] rounded-full bg-[#0c0d10] border border-[#3a404f] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)] divide-x divide-[#292d38] overflow-hidden"
        >
          <button
            type="button"
            title="Undo (⌘Z)"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
            className="w-[28px] sm:w-[34px] h-full inline-flex items-center justify-center text-[#b7bfd0] hover:text-white hover:bg-[#1e222b] active:bg-[#272c38] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#b7bfd0] transition-colors cursor-pointer disabled:cursor-default"
          >
            <Undo2 />
          </button>

          <button
            type="button"
            title={`Edit history (${historyCount}) — open full-screen timeline`}
            aria-label={`Open edit history (${historyCount} snapshots)`}
            aria-pressed={topPanelOpen && topPanelTab === 'history'}
            onClick={() => onToggleDevicePanel('history')}
            className={`px-1.5 sm:px-2.5 h-full inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              topPanelOpen && topPanelTab === 'history'
                ? 'bg-[#38bdf8]/20 text-[#7dd3fc]'
                : 'text-[#cfd6e3] hover:text-white hover:bg-[#1e222b] active:bg-[#272c38]'
            }`}
          >
            <History className="shrink-0" />
            <span className="hidden min-[460px]:inline text-[10.5px] font-mono tabular-nums font-medium leading-none">
              {historyCount}
            </span>
          </button>

          <button
            type="button"
            title="Redo (⇧⌘Z)"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={onRedo}
            className="w-[28px] sm:w-[34px] h-full inline-flex items-center justify-center text-[#b7bfd0] hover:text-white hover:bg-[#1e222b] active:bg-[#272c38] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#b7bfd0] transition-colors cursor-pointer disabled:cursor-default"
          >
            <Redo2 />
          </button>
        </div>

        {/* Right: Inline secondary + Zoom tools (>= 900px); compact Zoom & More popovers (< 900px) */}
        <div className="flex flex-nowrap items-center gap-0.5 sm:gap-1 shrink-0">
          {/* Desktop inline clipboard, guides, and zoom controls */}
          <div className="hidden min-[900px]:inline-flex items-center gap-0.5">
            <button
              type="button"
              title="Copy selected element (⌘C)"
              aria-label="Copy selected element"
              disabled={!hasSelection}
              onClick={onCopySelected}
              className="fs-tool disabled:opacity-35"
            >
              <ClipboardCopy />
            </button>
            <button
              type="button"
              title="Paste from clipboard (⌘V)"
              aria-label="Paste from clipboard"
              onClick={onPaste}
              className="fs-tool"
            >
              <ClipboardPaste />
            </button>

            <span className="fs-sep" aria-hidden="true" />

            <button
              type="button"
              title="Toggle 5 mm grid / guides"
              aria-label="Toggle 5 mm grid"
              onClick={onToggleGrid}
              className={`fs-tool ${showGrid ? 'is-active' : ''}`}
            >
              <Grid />
            </button>
            <button
              type="button"
              title="Lock element drag"
              aria-label="Lock element drag"
              onClick={onToggleLockDrag}
              className={`fs-tool ${lockDrag ? 'is-active' : ''}`}
            >
              {lockDrag ? <Lock /> : <Unlock />}
            </button>

            <span className="fs-sep" aria-hidden="true" />

            <div
              role="group"
              aria-label="Canvas zoom controls"
              className="fs-zoom-group inline-flex flex-nowrap items-center h-[34px] rounded-lg bg-[#17191f] border border-[#2d323e] divide-x divide-[#262a34] overflow-hidden"
            >
              <button
                type="button"
                title="Zoom out (⌘+wheel)"
                aria-label="Zoom out"
                disabled={zoom <= minZoom + 0.001}
                onClick={onZoomOut}
                className="w-[30px] h-full inline-flex items-center justify-center text-[#c5cbd6] hover:text-white hover:bg-[#232732] disabled:opacity-30 transition-colors cursor-pointer"
              >
                <Minus />
              </button>
              <span
                title="Current zoom level"
                className="px-2 h-full inline-flex items-center justify-center font-mono tabular-nums text-[10.5px] text-[#cfd4de] select-none min-w-[44px]"
              >
                {zoomPct}%
              </span>
              <button
                type="button"
                title="Zoom in (⌘+wheel)"
                aria-label="Zoom in"
                disabled={zoom >= maxZoom - 0.001}
                onClick={onZoomIn}
                className="w-[30px] h-full inline-flex items-center justify-center text-[#c5cbd6] hover:text-white hover:bg-[#232732] disabled:opacity-30 transition-colors cursor-pointer"
              >
                <Plus />
              </button>
              <button
                type="button"
                title="Fit to view — zoom to selected element (or whole sheet)"
                aria-label="Fit to view"
                onClick={onFitToView}
                className="w-[30px] h-full inline-flex items-center justify-center text-[#c5cbd6] hover:text-white hover:bg-[#232732] transition-colors cursor-pointer"
              >
                <Scan />
              </button>
              <button
                type="button"
                title={
                  fitLock
                    ? 'Fit lock on — click to fit sheet, long-press to unlock'
                    : 'Fit to screen — long-press to lock fit to view space'
                }
                aria-label="Fit to screen"
                aria-pressed={fitLock}
                onClick={onFitToScreen}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  fitLockTimerRef.current = window.setTimeout(() => {
                    fitLockTimerRef.current = null;
                    onToggleFitLock();
                  }, FIT_LOCK_LONG_PRESS_MS);
                }}
                onPointerUp={clearFitLockTimer}
                onPointerLeave={clearFitLockTimer}
                onPointerCancel={clearFitLockTimer}
                className={`relative w-[30px] h-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  fitLock
                    ? 'bg-[#e85d2a] text-white hover:bg-[#f26c3b]'
                    : 'text-[#c5cbd6] hover:text-white hover:bg-[#232732]'
                }`}
              >
                <Maximize2 />
                {fitLock && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Mobile / Narrow Zoom popover (< 900px) */}
          <div ref={zoomMenuRef} className="relative min-[900px]:hidden shrink-0">
            <button
              type="button"
              title="Zoom & fit controls"
              aria-label={`Zoom controls (${zoomPct}%)`}
              aria-haspopup="menu"
              aria-expanded={zoomMenuOpen}
              onClick={() => {
                setToolsOverflowOpen(false);
                setZoomMenuOpen((v) => !v);
              }}
              className={`fs-tool relative ${zoomMenuOpen || fitLock ? 'is-active' : ''}`}
            >
              <Search />
              {fitLock && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#e85d2a]"
                />
              )}
            </button>

            <AnchoredPopover
              open={zoomMenuOpen}
              onClose={() => setZoomMenuOpen(false)}
              containerRef={zoomMenuRef}
              align="right"
              side="bottom"
              role="menu"
              ariaLabel="Zoom and fit controls"
              className="w-[228px] max-w-[calc(100vw-16px)] p-2"
            >
              <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-[#292c34]">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoom <= minZoom + 0.001}
                  onClick={onZoomOut}
                  className="w-10 h-10 rounded-lg bg-[#22252d] hover:bg-[#2d313c] text-[#e6e9f0] disabled:opacity-35 inline-flex items-center justify-center shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex-1 text-center font-mono tabular-nums text-[12px] font-medium text-[#eceef2]">
                  {zoomPct}%
                </div>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoom >= maxZoom - 0.001}
                  onClick={onZoomIn}
                  className="w-10 h-10 rounded-lg bg-[#22252d] hover:bg-[#2d313c] text-[#e6e9f0] disabled:opacity-35 inline-flex items-center justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setZoomMenuOpen(false);
                  onFitToView();
                }}
                className="w-full min-h-[40px] px-2.5 rounded-lg flex items-center gap-2.5 text-left text-[12.5px] font-medium text-[#eceef2] hover:bg-[#262932] transition-colors"
              >
                <Scan className="w-4 h-4 text-[#98a0ae] shrink-0" />
                <span className="truncate">Fit to view</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setZoomMenuOpen(false);
                  onFitToScreen();
                }}
                className="w-full min-h-[40px] px-2.5 rounded-lg flex items-center gap-2.5 text-left text-[12.5px] font-medium text-[#eceef2] hover:bg-[#262932] transition-colors"
              >
                <Maximize2 className="w-4 h-4 text-[#98a0ae] shrink-0" />
                <span className="truncate">Fit to screen</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setZoomMenuOpen(false);
                  onToggleFitLock();
                }}
                className={`w-full min-h-[40px] px-2.5 rounded-lg flex items-center justify-between gap-2 text-left text-[12.5px] font-medium transition-colors ${
                  fitLock ? 'bg-[#e85d2a]/15 text-white' : 'text-[#eceef2] hover:bg-[#262932]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {fitLock ? (
                    <Lock className="w-4 h-4 text-[#ff9369] shrink-0" />
                  ) : (
                    <Unlock className="w-4 h-4 text-[#98a0ae] shrink-0" />
                  )}
                  <span className="truncate">Fit lock</span>
                </span>
                <span className={`text-[11px] shrink-0 ${fitLock ? 'text-[#ff9369]' : 'text-[#7f8796]'}`}>
                  {fitLock ? 'On' : 'Off'}
                </span>
              </button>
            </AnchoredPopover>
          </div>

          {/* Mobile / Narrow More Tools overflow popover (< 900px, right-aligned at far right edge) */}
          <div ref={toolsOverflowRef} className="relative min-[900px]:hidden shrink-0">
            <button
              type="button"
              title="More tools (Copy, Paste, Grid, Lock)"
              aria-label="More tools"
              aria-haspopup="menu"
              aria-expanded={toolsOverflowOpen}
              onClick={() => {
                setZoomMenuOpen(false);
                setToolsOverflowOpen((v) => !v);
              }}
              className={`fs-tool relative ${toolsOverflowOpen ? 'is-active' : ''}`}
            >
              <MoreHorizontal />
              {(showGrid || lockDrag) && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#e85d2a]"
                />
              )}
            </button>

            <AnchoredPopover
              open={toolsOverflowOpen}
              onClose={() => setToolsOverflowOpen(false)}
              containerRef={toolsOverflowRef}
              align="right"
              side="bottom"
              role="menu"
              ariaLabel="More canvas tools"
              className="w-[232px] max-w-[calc(100vw-16px)] p-1.5"
            >
              <button
                type="button"
                role="menuitem"
                disabled={!hasSelection}
                onClick={() => {
                  setToolsOverflowOpen(false);
                  onCopySelected();
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-[12.5px] font-medium hover:bg-[#262932] disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ClipboardCopy className="w-4 h-4 text-[#98a0ae] shrink-0" />
                  <span className="truncate">Copy selected</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#7f8796] shrink-0">⌘C</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOverflowOpen(false);
                  onPaste();
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-[12.5px] font-medium hover:bg-[#262932] transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ClipboardPaste className="w-4 h-4 text-[#98a0ae] shrink-0" />
                  <span className="truncate">Paste</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#7f8796] shrink-0">⌘V</span>
              </button>

              <div className="my-1 border-t border-[#292c34]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOverflowOpen(false);
                  onToggleGrid();
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-[12.5px] font-medium transition-colors ${
                  showGrid ? 'bg-[#e85d2a]/15 text-white' : 'hover:bg-[#262932] text-[#eceef2]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Grid className={`w-4 h-4 shrink-0 ${showGrid ? 'text-[#ff9369]' : 'text-[#98a0ae]'}`} />
                  <span className="truncate">5 mm grid</span>
                </span>
                <span className={`text-[11px] font-medium shrink-0 ${showGrid ? 'text-[#ff9369]' : 'text-[#7f8796]'}`}>
                  {showGrid ? 'On' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOverflowOpen(false);
                  onToggleLockDrag();
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-[12.5px] font-medium transition-colors ${
                  lockDrag ? 'bg-[#e85d2a]/15 text-white' : 'hover:bg-[#262932] text-[#eceef2]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {lockDrag ? (
                    <Lock className="w-4 h-4 text-[#ff9369] shrink-0" />
                  ) : (
                    <Unlock className="w-4 h-4 text-[#98a0ae] shrink-0" />
                  )}
                  <span className="truncate">Lock drag</span>
                </span>
                <span className={`text-[11px] font-medium shrink-0 ${lockDrag ? 'text-[#ff9369]' : 'text-[#7f8796]'}`}>
                  {lockDrag ? 'Locked' : 'Unlocked'}
                </span>
              </button>
            </AnchoredPopover>
          </div>
        </div>
      </div>
    </header>
  );
};
