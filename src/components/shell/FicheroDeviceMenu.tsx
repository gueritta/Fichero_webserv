import React, { useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  History,
  ListOrdered,
  Settings,
  Terminal,
  Wifi,
} from 'lucide-react';
import { DEFAULT_DEVICE_LABEL } from '../../constants/machineConfig';
import type { PrinterStatus, TopPanelTab } from '../../types/studio';
import type { MonitorSubTab } from '../top-panel/TopPanelMonitorTab';
import { AnchoredPopover } from './AnchoredPopover';

export interface FicheroDeviceMenuProps {
  printer: PrinterStatus;
  deviceName?: string | null;
  printInProgress: boolean;
  hasActiveJob?: boolean;
  activeJobPaused?: boolean;
  terminalHasAlert: boolean;
  queuedCount: number;
  debugMode?: boolean;
  topPanelOpen: boolean;
  topPanelTab: TopPanelTab;
  onOpenPrinterModal: () => void;
  onToggleDevicePanel: (tab: TopPanelTab) => void;
  onOpenMonitorSubTab?: (subTab: MonitorSubTab) => void;
}

export const FicheroDeviceMenu: React.FC<FicheroDeviceMenuProps> = ({
  printer,
  deviceName = null,
  printInProgress,
  hasActiveJob = false,
  activeJobPaused = false,
  terminalHasAlert,
  queuedCount,
  debugMode = false,
  topPanelOpen,
  topPanelTab,
  onOpenPrinterModal,
  onToggleDevicePanel,
  onOpenMonitorSubTab,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
  const resolvedDeviceName = (deviceName || printer.model || DEFAULT_DEVICE_LABEL).trim();
  const monitorOpen =
    topPanelOpen && (topPanelTab === 'monitor' || topPanelTab === 'queue' || topPanelTab === 'terminal');

  const openSubTab = (subTab: MonitorSubTab, fallbackTab: TopPanelTab) => {
    setMenuOpen(false);
    if (onOpenMonitorSubTab) {
      onOpenMonitorSubTab(subTab);
    } else {
      onToggleDevicePanel(fallbackTab);
    }
  };

  return (
    <div ref={containerRef} className="relative min-w-0 max-w-full">
      <button
        type="button"
        className={`fs-pill max-w-full ${menuOpen ? 'bg-[#2c2f37]' : ''}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((v) => !v)}
        title={
          debugMode
            ? 'Debug Mode ON — showing all menu items'
            : printer.connected
            ? `Printer connected${hasBatteryPct ? ` · ${printer.batteryPct}% battery` : ''} — open device menu`
            : 'Printer offline — Connect, decode wire frames, or open Settings'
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
                <span className="fs-battery-fill" style={{ width: `${printer.batteryPct}%` }} />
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
            menuOpen ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      <AnchoredPopover
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        containerRef={containerRef}
        align="left"
        side="bottom"
        role="menu"
        ariaLabel="Printer status and device panels"
        className="w-[276px] max-w-[calc(100vw-16px)] p-1.5"
      >
        {!printer.connected && !debugMode ? (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenPrinterModal();
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left bg-[#e85d2a]/10 hover:bg-[#e85d2a]/20 border border-[#e85d2a]/30 text-[#eceef2] transition-colors mb-1"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Wifi className="w-4 h-4 shrink-0 text-[#e85d2a]" />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold truncate">Connect Printer</span>
                  <span className="block text-[10px] text-[#98a0ae] truncate">Bluetooth or WiFi bridge</span>
                </span>
              </span>
              <span className="text-[11px] font-medium text-[#ffb090] shrink-0">Pair</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openSubTab('terminal', 'terminal')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Terminal className="w-4 h-4 shrink-0 text-emerald-400" />
                <span className="text-[12px] font-medium truncate">Terminal &amp; Packet Lab</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">Offline</span>
            </button>

            {queuedCount > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => openSubTab('queue', 'queue')}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ListOrdered className="w-4 h-4 shrink-0 text-[#e85d2a]" />
                  <span className="text-[12px] font-medium truncate">Print Queue</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#e85d2a] shrink-0">{queuedCount} queued</span>
              </button>
            )}

            <div className="my-1 border-t border-[#292c34]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleDevicePanel('history');
              }}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                topPanelOpen && topPanelTab === 'history'
                  ? 'bg-[#e85d2a]/15 text-white'
                  : 'hover:bg-[#262932] text-[#eceef2]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <History className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Snapshot History</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">
                {topPanelOpen && topPanelTab === 'history' ? 'Open' : 'View'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleDevicePanel('settings');
              }}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                topPanelOpen && topPanelTab === 'settings'
                  ? 'bg-[#e85d2a]/15 text-white'
                  : 'hover:bg-[#262932] text-[#eceef2]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Software Settings</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">
                {topPanelOpen && topPanelTab === 'settings' ? 'Open' : 'Edit'}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => openSubTab('overview', 'monitor')}
              className={`w-full min-h-[48px] px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                monitorOpen ? 'bg-[#e85d2a]/15 text-white' : 'hover:bg-[#262932] text-[#eceef2]'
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
                    {terminalHasAlert && <span className="text-amber-400 font-medium">· Alert</span>}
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
              onClick={() => openSubTab('link', 'monitor')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Wifi className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Network &amp; Connection</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">Link</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openSubTab('queue', 'queue')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ListOrdered className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Print Queue</span>
              </span>
              <span className="text-[10.5px] font-mono text-[#98a0ae] shrink-0">
                {queuedCount > 0 ? `${queuedCount} queued` : 'View'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openSubTab('terminal', 'terminal')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#262932] text-[#eceef2] transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Terminal className="w-4 h-4 shrink-0 text-emerald-400" />
                <span className="text-[12px] font-medium truncate">Terminal &amp; Packet Lab</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">Logs / CLI</span>
            </button>

            {debugMode && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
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
            )}

            <div className="my-1 border-t border-[#292c34]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleDevicePanel('history');
              }}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                topPanelOpen && topPanelTab === 'history'
                  ? 'bg-[#e85d2a]/15 text-white'
                  : 'hover:bg-[#262932] text-[#eceef2]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <History className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Snapshot History</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">
                {topPanelOpen && topPanelTab === 'history' ? 'Open' : 'View'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleDevicePanel('settings');
              }}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                topPanelOpen && topPanelTab === 'settings'
                  ? 'bg-[#e85d2a]/15 text-white'
                  : 'hover:bg-[#262932] text-[#eceef2]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className="w-4 h-4 shrink-0 text-[#98a0ae]" />
                <span className="text-[12px] font-medium truncate">Software Settings</span>
              </span>
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">
                {topPanelOpen && topPanelTab === 'settings' ? 'Open' : 'Edit'}
              </span>
            </button>
          </>
        )}
      </AnchoredPopover>
    </div>
  );
};
