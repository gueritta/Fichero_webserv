import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Ban,
  BatteryCharging,
  Bluetooth,
  BluetoothSearching,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Layers,
  ListOrdered,
  Loader2,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ScrollText,
  Square,
  Terminal,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { PrinterStatus, PrintJob, RollTrackerState } from '../../types/studio';
import type { RollFeedState } from '../../hooks/usePrinterAndQueue';
import type { BleConnectPhase, BleDeviceSummary } from '../../utils/printerClient';
import type { PacketTelemetry, StudioLogEntry } from '../../utils/studioLog';
import { formatLengthMm, getRemainingLengthMm } from '../../utils/rollTracker';
import { PrinterConnectionPanel } from '../common/PrinterConnectionPanel';
import { TopPanelQueueTab } from './TopPanelQueueTab';
import { TopPanelTerminalTab } from './TopPanelTerminalTab';
import {
  LEVEL_BADGE,
  LOG_FILTERS,
  TERMINAL_SUB_TABS,
  formatLogTime,
  type LogFilter,
  type TerminalSubTab,
} from './topPanelConfig';

export type MonitorSubTab = 'overview' | 'link' | 'terminal' | 'queue';

export interface TopPanelMonitorTabProps {
  initialSubTab?: MonitorSubTab;
  initialSubTabSeq?: number;
  printer: PrinterStatus;
  transportKind: 'webble' | 'bridge';
  webBleSupported: boolean;
  webBleConnected: boolean;
  blePhase: BleConnectPhase;
  bleDetail: string | null;
  bleError: string | null;
  bleDeviceName: string | null;
  rememberedBleDevices: BleDeviceSummary[];
  rollTracker: RollTrackerState;
  jobs: PrintJob[];
  activeJob: PrintJob | null;
  activeJobElapsedSec: number;
  termTab: TerminalSubTab;
  filter: LogFilter;
  telemetry: PacketTelemetry | null;
  filteredLogs: StudioLogEntry[];
  cmdInput: string;
  listRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onTermTabChange: (st: TerminalSubTab) => void;
  onFilterChange: (f: LogFilter) => void;
  onClearLogs: () => void;
  onCopyLog: () => void;
  onCmdInputChange: (val: string) => void;
  onCmdKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onPauseResumeJob: (id: string) => void;
  onAbortJob: (id: string) => void;
  onAbortAndEditJob: (id: string) => void;
  onDismissActiveJob: (id: string) => void;
  onRepeatJob: (job: PrintJob) => void;
  onEditJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
  onSaveBridgeUrl: (url: string) => void;
  onSaveThreshold: (pct: number) => void;
  onPollNow: () => void;
  onConnectWebBle: (acceptAll?: boolean) => void;
  onReconnectWebBle: (deviceId?: string) => void;
  onDisconnectWebBle: () => void;
  onForgetWebBle: (deviceId?: string) => void;
  onUseWebBle: () => void;
  onUseBridge: () => void;
  rollFeedState: RollFeedState | null;
  onFeedRoll: (direction: 'forward' | 'reverse', mm: number) => void;
  onStopFeed: () => void;
  debugMode?: boolean;
  onToast?: (msg: string) => void;
}

const ROLL_FEED_STORAGE_KEY = 'fichero_studio_roll_feed_mm_v1';

const ROLL_FEED_OPTIONS = [
  { label: '5mm', mm: 5 },
  { label: '2cm', mm: 20 },
  { label: '5cm', mm: 50 },
  { label: '10cm', mm: 100 },
  { label: '20cm', mm: 200 },
  { label: '50cm', mm: 500 },
  { label: '100cm', mm: 1000 },
  { label: '200cm', mm: 2000 },
  { label: '500cm', mm: 5000 },
  { label: '750cm', mm: 7500 },
] as const;

function loadPreferredFeedMm(): number {
  try {
    const raw = Number(localStorage.getItem(ROLL_FEED_STORAGE_KEY));
    if (ROLL_FEED_OPTIONS.some((o) => o.mm === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 50; // default 5cm
}

function formatFeedMm(mm: number): string {
  if (mm >= 10) {
    const cm = mm / 10;
    return Number.isInteger(cm) ? `${cm}cm` : `${cm.toFixed(1)}cm`;
  }
  return `${Math.round(mm)}mm`;
}

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatClockTime(ts: number | null): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const TopPanelMonitorTab: React.FC<TopPanelMonitorTabProps> = ({
  initialSubTab = 'overview',
  initialSubTabSeq = 0,
  printer,
  transportKind,
  webBleSupported,
  webBleConnected,
  blePhase,
  bleDetail,
  bleError,
  bleDeviceName,
  rememberedBleDevices,
  rollTracker,
  jobs,
  activeJob,
  activeJobElapsedSec,
  termTab,
  filter,
  telemetry,
  filteredLogs,
  cmdInput,
  listRef,
  inputRef,
  onTermTabChange,
  onFilterChange,
  onClearLogs,
  onCopyLog,
  onCmdInputChange,
  onCmdKeyDown,
  onSubmitCommand,
  onPauseResumeJob,
  onAbortJob,
  onAbortAndEditJob,
  onDismissActiveJob,
  onRepeatJob,
  onEditJob,
  onDeleteJob,
  onClearJobs,
  onSaveBridgeUrl,
  onSaveThreshold,
  onPollNow,
  onConnectWebBle,
  onReconnectWebBle,
  onDisconnectWebBle,
  onForgetWebBle,
  onUseWebBle,
  onUseBridge,
  rollFeedState,
  onFeedRoll,
  onStopFeed,
  debugMode = false,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<MonitorSubTab>(initialSubTab);
  const [feedMm, setFeedMm] = useState<number>(() => loadPreferredFeedMm());

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, initialSubTabSeq]);

  const handleChangeFeedMm = (mm: number) => {
    setFeedMm(mm);
    try {
      localStorage.setItem(ROLL_FEED_STORAGE_KEY, String(mm));
    } catch {
      // ignore storage errors
    }
  };

  const selectedFeedLabel = useMemo(
    () => ROLL_FEED_OPTIONS.find((o) => o.mm === feedMm)?.label ?? formatFeedMm(feedMm),
    [feedMm]
  );

  const isFeeding = Boolean(rollFeedState?.active);
  const feedPct =
    rollFeedState && rollFeedState.targetMm > 0
      ? Math.max(2, Math.min(100, Math.round((rollFeedState.movedMm / rollFeedState.targetMm) * 100)))
      : 0;
  const isPrinterOnline = printer.connected || (transportKind === 'webble' && webBleConnected);
  const canMoveRoll = (isPrinterOnline || debugMode) && !isFeeding && activeJob?.status !== 'printing';

  const upcomingQueue = useMemo(
    () => jobs.filter((j) => j.status === 'queued'),
    [jobs]
  );
  const completedCount = useMemo(
    () => jobs.filter((j) => j.status === 'sent' || j.status === 'exported').length,
    [jobs]
  );
  const recentLogs = useMemo(() => filteredLogs.slice(-5).reverse(), [filteredLogs]);

  const batteryHist = printer.batteryHistory;
  const batterySparkPath =
    batteryHist.length > 1
      ? batteryHist
          .map((p, i) => {
            const x = (i / (batteryHist.length - 1)) * 160;
            const y = 26 - (Math.max(0, Math.min(100, p.pct)) / 100) * 20;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  const remainingMm = getRemainingLengthMm(rollTracker);
  const rollPct =
    rollTracker.totalLengthMm > 0
      ? Math.max(0, Math.min(100, Math.round((remainingMm / rollTracker.totalLengthMm) * 100)))
      : 0;

  const isPaused = activeJob?.status === 'paused';
  const bleBusy = blePhase === 'scanning' || blePhase === 'connecting' || blePhase === 'subscribing';
  const lowBattery =
    printer.batteryPct !== null && printer.batteryPct <= printer.lowBatteryThreshold;

  const machineLabel = activeJob
    ? isPaused
      ? 'Paused'
      : 'Printing'
    : printer.connected
    ? printer.lastError
      ? 'Error'
      : 'Online'
    : 'Offline';

  const machineDotClass = activeJob
    ? isPaused
      ? 'bg-amber-400'
      : 'bg-emerald-400 animate-pulse'
    : printer.connected
    ? printer.lastError
      ? 'bg-red-400'
      : 'bg-emerald-400'
    : 'bg-[#6b7280]';

  const machineBadgeClass = activeJob
    ? isPaused
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    : printer.connected
    ? printer.lastError
      ? 'bg-red-500/15 text-red-300 border-red-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    : 'bg-[#262932] text-[#98a0ae] border-[#343844]';

  const subTabs: Array<{ id: MonitorSubTab; label: string; icon: React.ReactNode; badge?: string | number }> = [
    { id: 'overview', label: 'Dashboard', icon: <Gauge className="w-3.5 h-3.5" /> },
    { id: 'link', label: 'Network & Link', icon: <Wifi className="w-3.5 h-3.5" /> },
    { id: 'terminal', label: 'Terminal', icon: <Terminal className="w-3.5 h-3.5" /> },
    {
      id: 'queue',
      label: 'Queue',
      icon: <ListOrdered className="w-3.5 h-3.5" />,
      badge: upcomingQueue.length > 0 ? upcomingQueue.length : undefined,
    },
  ];

  const transportLabel =
    transportKind === 'webble' ? 'Web Bluetooth' : 'HTTP / WiFi bridge';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0d0e11]">
      {/* Sub-navigation bar */}
      <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-[#20232b] bg-[#141519] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-0">
          {subTabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? 'bg-[#e85d2a]/15 text-white border border-[#e85d2a]/40'
                    : 'text-[#8e96a6] hover:text-white hover:bg-[#1f222a] border border-transparent'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#e85d2a] text-white leading-none">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="shrink-0 hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={onPollNow}
            title="Poll device status"
            className="min-h-[30px] px-2.5 rounded-lg bg-[#1c1e24] hover:bg-[#262932] border border-[#292c34] text-[11px] text-[#cfd4de] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Poll</span>
          </button>
          <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${machineBadgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${machineDotClass}`} />
            <span>{machineLabel}</span>
            {activeJob && (
              <span className="font-mono tabular-nums text-[10.5px] opacity-90">
                · {formatElapsed(activeJobElapsedSec)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Sub-tab 1: Hardware Dashboard */}
      {subTab === 'overview' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5">
          <div className="max-w-6xl mx-auto space-y-4">
            {/* Paper Roll Control bar directly under Dashboard tab selection */}
            <div className="relative p-3 sm:px-4 rounded-xl bg-[#141519] border border-[#242731] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1c1f28] border border-[#2b2f3b] flex items-center justify-center shrink-0">
                    <ScrollText className="w-4 h-4 text-[#e85d2a]" />
                  </div>
                  <div className="leading-tight min-w-0">
                    <div className="text-[12px] font-semibold text-[#eceef2] whitespace-nowrap">
                      Roll Feed
                    </div>
                    <div className="text-[10.5px] font-mono tabular-nums text-[#7f8796] truncate">
                      {formatLengthMm(remainingMm)} left
                    </div>
                  </div>
                </div>

                {isFeeding && rollFeedState ? (
                  <div className="flex items-center gap-2.5 flex-1 sm:flex-initial justify-end min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-3.5 h-3.5 text-[#e85d2a] animate-spin shrink-0" />
                      <span className="text-[11.5px] font-medium text-[#eceef2] truncate font-mono tabular-nums">
                        {rollFeedState.direction === 'forward' ? 'Unrolling' : 'Retracting'}{' '}
                        {formatFeedMm(rollFeedState.movedMm)} / {formatFeedMm(rollFeedState.targetMm)}
                      </span>
                      <span className="text-[10.5px] font-mono tabular-nums text-[#8e96a6] shrink-0">
                        {feedPct}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onStopFeed}
                      className="min-h-[38px] px-3.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-red-200 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                    <button
                      type="button"
                      onClick={() => onFeedRoll('reverse', feedMm)}
                      disabled={!canMoveRoll}
                      title={
                        !isPrinterOnline
                          ? 'Connect printer to retract roll'
                          : activeJob?.status === 'printing'
                          ? 'Wait for or abort active job before moving roll'
                          : `Retract roll ${selectedFeedLabel} (ESC K)`
                      }
                      className="min-h-[38px] px-3 sm:px-4 rounded-lg bg-[#1d2028] hover:bg-[#282c36] active:bg-[#313644] disabled:opacity-45 disabled:hover:bg-[#1d2028] border border-[#2f3441] text-[#e6e9f0] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ArrowUp className="w-3.5 h-3.5 text-[#9aa3b2]" />
                      <span>Retract</span>
                    </button>

                    <label className="sr-only" htmlFor="live-roll-feed-qty">
                      Roll feed distance
                    </label>
                    <select
                      id="live-roll-feed-qty"
                      value={feedMm}
                      onChange={(e) => handleChangeFeedMm(Number(e.target.value))}
                      aria-label="Roll feed distance"
                      className="min-h-[38px] pl-3 pr-7 rounded-lg bg-[#0d0e11] hover:border-[#414758] focus:border-[#e85d2a] focus:outline-none border border-[#2f3441] text-[12px] font-mono tabular-nums font-semibold text-[#eceef2] cursor-pointer transition-colors"
                    >
                      {ROLL_FEED_OPTIONS.map((opt) => (
                        <option key={opt.mm} value={opt.mm} className="bg-[#141519] text-[#eceef2]">
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => onFeedRoll('forward', feedMm)}
                      disabled={!canMoveRoll}
                      title={
                        !isPrinterOnline
                          ? 'Connect printer to unroll paper'
                          : activeJob?.status === 'printing'
                          ? 'Wait for or abort active job before moving roll'
                          : `Unroll paper ${selectedFeedLabel} (ESC J)`
                      }
                      className="min-h-[38px] px-3 sm:px-4 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] active:bg-[#d9501e] disabled:opacity-45 disabled:hover:bg-[#e85d2a] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Unroll</span>
                    </button>
                  </div>
                )}
              </div>

              {!isFeeding && !isPrinterOnline && (
                <div className="mt-2 pt-2 border-t border-[#20232b] flex items-center justify-between gap-2 text-[10.5px] text-[#8e96a6]">
                  <span>Connect a printer to enable Unroll &amp; Retract.</span>
                  <button
                    type="button"
                    onClick={() => setSubTab('link')}
                    className="text-[#e85d2a] hover:text-[#f58a5f] font-medium whitespace-nowrap"
                  >
                    Connect →
                  </button>
                </div>
              )}
              {!isFeeding && isPrinterOnline && feedMm >= 1000 && (
                <div className="mt-2 pt-2 border-t border-[#20232b] text-[10.5px] text-amber-300/90">
                  Long feed ({selectedFeedLabel}) selected — Stop button stays available while moving.
                </div>
              )}

              {/* Bottom progress line during active roll motion */}
              {isFeeding && rollFeedState && (
                <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-[#20232b] overflow-hidden">
                  <div
                    className="h-full bg-[#e85d2a] transition-all duration-150"
                    style={{ width: `${feedPct}%` }}
                  />
                </div>
              )}
            </div>

            {/* Offline quick-connect banner */}
            {(!isPrinterOnline || debugMode) && (
              <div className="p-3 sm:px-4 rounded-xl bg-[#16181f] border border-[#2c303b] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#e85d2a]/15 border border-[#e85d2a]/35 flex items-center justify-center shrink-0">
                    {transportKind === 'webble' ? (
                      <Bluetooth className="w-4 h-4 text-[#e85d2a]" />
                    ) : (
                      <Wifi className="w-4 h-4 text-[#e85d2a]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#eceef2] truncate">
                      No printer connected
                    </div>
                    <div className="text-[11px] text-[#8e96a6] truncate">
                      {bleError && !bleBusy
                        ? bleError
                        : transportKind === 'webble'
                        ? 'Scan all paired & unpaired Bluetooth devices — pick yours to auto-pair and connect.'
                        : 'Configure your WiFi / HTTP bridge URL or switch to Web Bluetooth.'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {transportKind === 'webble' && webBleSupported && (
                    <>
                      <button
                        type="button"
                        onClick={() => onConnectWebBle(true)}
                        disabled={bleBusy}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] disabled:opacity-60 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {bleBusy ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{bleDetail || 'Pairing…'}</span>
                          </>
                        ) : (
                          <>
                            <BluetoothSearching className="w-3.5 h-3.5" />
                            <span>Scan All Devices</span>
                          </>
                        )}
                      </button>
                      {rememberedBleDevices.length > 0 && !bleBusy && (
                        <button
                          type="button"
                          onClick={() => onReconnectWebBle(rememberedBleDevices[0].id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#eceef2] text-[11.5px] font-medium inline-flex items-center gap-1.5"
                        >
                          <Bluetooth className="w-3.5 h-3.5 text-[#e85d2a]" />
                          <span className="truncate max-w-[140px]">{rememberedBleDevices[0].name}</span>
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubTab('link')}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#cfd4de] hover:text-white text-[11.5px] font-medium"
                  >
                    Network Settings
                  </button>
                </div>
              </div>
            )}

            {/* KPI Telemetry Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* KPI 1: Status */}
              <div className="p-3.5 rounded-xl bg-[#141519] border border-[#242731] flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
                  <span>Device State</span>
                  <span className={`w-2 h-2 rounded-full ${machineDotClass}`} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[20px] font-semibold text-[#eceef2] tracking-tight">
                    {machineLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[#8e96a6]">
                  <span className="truncate">{transportLabel}</span>
                  <span className="font-mono tabular-nums shrink-0">{formatClockTime(printer.lastChecked)}</span>
                </div>
              </div>

              {/* KPI 2: Battery */}
              <div
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2 ${
                  lowBattery
                    ? 'bg-amber-500/5 border-amber-500/35'
                    : 'bg-[#141519] border-[#242731]'
                }`}
              >
                <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
                  <span className="flex items-center gap-1">
                    <BatteryCharging className={`w-3.5 h-3.5 ${lowBattery ? 'text-amber-400' : 'text-[#8e96a6]'}`} />
                    Battery
                  </span>
                  {batterySparkPath && (
                    <span className="font-mono text-[9.5px] text-[#6f7787]">{batteryHist.length} pts</span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span
                    className={`text-[22px] font-mono font-semibold tabular-nums leading-none ${
                      lowBattery ? 'text-amber-300' : 'text-[#eceef2]'
                    }`}
                  >
                    {printer.batteryPct !== null ? `${printer.batteryPct}%` : '—'}
                  </span>
                  {batterySparkPath && (
                    <svg viewBox="0 0 160 28" className="w-20 h-7 shrink-0">
                      <path d={batterySparkPath} fill="none" stroke={lowBattery ? '#fbbf24' : '#e85d2a'} strokeWidth="2" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#23262e] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      lowBattery ? 'bg-amber-400' : printer.batteryPct !== null ? 'bg-emerald-400' : 'bg-[#343844]'
                    }`}
                    style={{ width: `${printer.batteryPct ?? 0}%` }}
                  />
                </div>
              </div>

              {/* KPI 3: Active Roll */}
              <div className="p-3.5 rounded-xl bg-[#141519] border border-[#242731] flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
                  <span>Active Roll</span>
                  <span className="font-mono tabular-nums text-[#cfd4de]">{rollPct}%</span>
                </div>
                <div className="text-[20px] font-mono font-semibold tabular-nums text-[#eceef2] leading-none truncate">
                  {formatLengthMm(remainingMm)}
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-[#23262e] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        rollPct < 15 ? 'bg-red-400' : rollPct < 35 ? 'bg-amber-400' : 'bg-[#e85d2a]'
                      }`}
                      style={{ width: `${rollPct}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[#8e96a6] truncate">{rollTracker.rollName}</div>
                </div>
              </div>

              {/* KPI 4: Queue */}
              <button
                type="button"
                onClick={() => setSubTab('queue')}
                className="p-3.5 rounded-xl bg-[#141519] hover:bg-[#191b22] border border-[#242731] text-left flex flex-col justify-between gap-2 transition-colors"
              >
                <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
                  <span>Print Queue</span>
                  <ListOrdered className="w-3.5 h-3.5 text-[#8e96a6]" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[22px] font-mono font-semibold tabular-nums text-[#eceef2] leading-none">
                    {upcomingQueue.length}
                  </span>
                  <span className="text-[11px] text-[#8e96a6]">waiting</span>
                </div>
                <div className="text-[10.5px] text-[#8e96a6] flex items-center justify-between">
                  <span>{completedCount} completed</span>
                  <span className="text-[#e85d2a] font-medium">Open →</span>
                </div>
              </button>
            </div>

            {/* Main 12-column dashboard layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Primary Column: Active Job Console + Live Activity */}
              <div className="lg:col-span-7 space-y-4">
                <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Activity className={`w-4 h-4 shrink-0 ${activeJob ? 'text-[#e85d2a]' : 'text-[#7f8796]'}`} />
                      <h3 className="text-[13px] font-semibold text-[#eceef2] truncate">
                        {activeJob ? `Active Job · ${activeJob.labelName}` : 'Print Job Console'}
                      </h3>
                    </div>
                    {activeJob ? (
                      <span
                        className={`shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono uppercase text-[9.5px] ${
                          isPaused
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {isPaused ? 'Paused' : 'Printing'} · {formatElapsed(activeJobElapsedSec)}
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-mono uppercase text-[#6f7787]">Standby</span>
                    )}
                  </div>

                  {activeJob ? (
                    <>
                      <div className="flex items-start gap-3.5">
                        {activeJob.thumbUrl && (
                          <div className="p-1.5 rounded-lg bg-white border border-[#343844] shrink-0 shadow-sm">
                            <img
                              src={activeJob.thumbUrl}
                              alt=""
                              className="w-24 h-20 object-contain ink-crisp"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#cfd4de]">
                            <span className="capitalize inline-flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-[#8e96a6]" />
                              {activeJob.mode} · {activeJob.copies} {activeJob.copies === 1 ? 'copy' : 'copies'}
                            </span>
                            <span className="font-mono text-[#8e96a6]">
                              {activeJob.widthDots}×{activeJob.heightDots} dots
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="h-2.5 w-full rounded-full bg-[#22252e] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isPaused
                                    ? 'w-2/3 bg-amber-400/85'
                                    : 'w-full bg-gradient-to-r from-[#e85d2a] via-amber-400 to-[#e85d2a] animate-pulse'
                                }`}
                              />
                            </div>
                            <p className="text-[11px] text-[#8e96a6] leading-snug">
                              {activeJob.note || (isPaused ? 'Paused locally in Live Monitor.' : 'Job dispatched — monitoring active session.')}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Spec Matrix */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Output DPI</div>
                          <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                            {activeJob.dpi ? `${activeJob.dpi} DPI` : '—'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Pages</div>
                          <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                            {activeJob.pages ?? activeJob.copies}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Payload</div>
                          <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                            {formatBytes(activeJob.totalBytes)}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Heat / Speed</div>
                          <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                            D{activeJob.density} / S{activeJob.speed}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d] col-span-2">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Dither Mode</div>
                          <div className="font-mono text-[#eceef2] capitalize mt-0.5 truncate">
                            {activeJob.dither || '—'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d] col-span-2">
                          <div className="text-[9.5px] uppercase text-[#6f7787]">Transport</div>
                          <div className="font-mono text-[#eceef2] mt-0.5">
                            {activeJob.transport === 'webble'
                              ? 'Web Bluetooth'
                              : activeJob.transport === 'bridge'
                              ? 'HTTP / WiFi bridge'
                              : 'Local'}
                          </div>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#22252d]">
                        <button
                          type="button"
                          onClick={() => onPauseResumeJob(activeJob.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#eceef2] text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          {isPaused ? (
                            <Play className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Pause className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          {isPaused ? 'Resume' : 'Pause'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onAbortJob(activeJob.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Abort
                        </button>

                        <button
                          type="button"
                          onClick={() => onAbortAndEditJob(activeJob.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Abort + Edit Job
                        </button>

                        <button
                          type="button"
                          onClick={() => onDismissActiveJob(activeJob.id)}
                          className="ml-auto min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1c1e24] hover:bg-[#262932] border border-[#292c34] text-[#c5cbd6] hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          Done
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="py-6 px-3 rounded-lg bg-[#101115] border border-dashed border-[#262932] flex flex-col items-center justify-center text-center gap-2">
                      <div className="w-9 h-9 rounded-full bg-[#1a1d25] flex items-center justify-center">
                        <Activity className="w-4 h-4 text-[#7f8796]" />
                      </div>
                      <div className="text-[12.5px] font-medium text-[#d5d9e2]">
                        Printer idle &amp; ready for next job
                      </div>
                      <p className="text-[11px] text-[#7f8796] max-w-sm">
                        Press Print in Print Review to launch a job here with live elapsed timing, pause, abort, and abort + edit controls.
                      </p>
                    </div>
                  )}
                </section>

                {/* Live Activity Stream */}
                <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-[#e85d2a]" />
                      <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Recent Activity</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('terminal')}
                      className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
                    >
                      Open Terminal
                    </button>
                  </div>

                  {recentLogs.length === 0 ? (
                    <div className="text-[11px] text-[#6f7787] py-2 font-mono">
                      No recent console events.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1e2129] rounded-lg bg-[#0f1014] border border-[#22252d] px-2.5">
                      {recentLogs.map((entry) => (
                        <div key={entry.id} className="py-1.5 flex items-start gap-2 font-mono text-[10.5px]">
                          <span className="text-[#5c6370] tabular-nums shrink-0">{formatLogTime(entry.ts)}</span>
                          <span className={`uppercase text-[9px] w-10 shrink-0 ${LEVEL_BADGE[entry.level]}`}>
                            {entry.level === 'packet' ? 'pkt' : entry.level}
                          </span>
                          <span className="text-[#cfd4de] truncate min-w-0">
                            {entry.message}
                            {entry.detail && <span className="text-[#6f7787]"> · {entry.detail}</span>}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Secondary Column: Hardware Details + Upcoming Queue */}
              <div className="lg:col-span-5 space-y-4">
                {/* Upcoming Queue */}
                <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ListOrdered className="w-4 h-4 text-[#e85d2a]" />
                      <h3 className="text-[13px] font-semibold text-[#eceef2]">Upcoming Queue</h3>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#262932] text-[#cfd4de]">
                        {upcomingQueue.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('queue')}
                      className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
                    >
                      All ({jobs.length})
                    </button>
                  </div>

                  {upcomingQueue.length === 0 ? (
                    <div className="py-6 text-center text-[11.5px] text-[#7f8796] border border-dashed border-[#262932] rounded-lg">
                      No staged jobs waiting.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {upcomingQueue.map((job, idx) => (
                        <div
                          key={job.id}
                          className="p-2.5 rounded-lg bg-[#191b22] border border-[#272a34] flex items-center gap-2.5"
                        >
                          <span className="font-mono text-[10px] text-[#7f8796] w-5 text-center shrink-0">
                            #{idx + 1}
                          </span>
                          {job.thumbUrl && (
                            <img
                              src={job.thumbUrl}
                              alt=""
                              className="w-10 h-8 rounded bg-white border border-[#323642] object-contain shrink-0 ink-crisp"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[11.5px] font-medium text-[#eceef2] truncate capitalize">
                              {job.labelName} · {job.copies}×
                            </div>
                            <div className="text-[10px] font-mono tabular-nums text-[#8e96a6] truncate">
                              {job.widthDots}×{job.heightDots}
                              {job.dpi ? ` · ${job.dpi} DPI` : ''} · D{job.density}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onEditJob(job)}
                            className="px-2 py-1 rounded-md bg-[#262932] hover:bg-[#e85d2a] text-[#eceef2] hover:text-white text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Remove from queue"
                            aria-label="Remove from queue"
                            onClick={() => onDeleteJob(job.id)}
                            className="p-1 rounded-md text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#262932] transition-colors shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Hardware Specs */}
                <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-[#8e96a6]" />
                      <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Hardware Info</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('link')}
                      className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
                    >
                      Configure
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
                      <div className="text-[9.5px] text-[#6f7787]">Model</div>
                      <div className="font-mono text-[#eceef2] truncate">{bleDeviceName || printer.model || '—'}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
                      <div className="text-[9.5px] text-[#6f7787]">Firmware</div>
                      <div className="font-mono text-[#eceef2] truncate">{printer.firmware || '—'}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
                      <div className="text-[9.5px] text-[#6f7787]">Serial</div>
                      <div className="font-mono text-[#eceef2] truncate">{printer.serial || '—'}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
                      <div className="text-[9.5px] text-[#6f7787]">Auto shut-off</div>
                      <div className="font-mono tabular-nums text-[#eceef2]">
                        {printer.shutTimeMin !== null ? `${printer.shutTimeMin} min` : '—'}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Network & Link */}
      {subTab === 'link' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-[#141519]">
          <div className="max-w-2xl mx-auto">
            <PrinterConnectionPanel
              status={printer}
              onSaveBridgeUrl={onSaveBridgeUrl}
              onSaveThreshold={onSaveThreshold}
              onPollNow={onPollNow}
              transportKind={transportKind}
              webBleSupported={webBleSupported}
              webBleConnected={webBleConnected}
              blePhase={blePhase}
              bleDetail={bleDetail}
              bleError={bleError}
              bleDeviceName={bleDeviceName}
              rememberedBleDevices={rememberedBleDevices}
              onConnectWebBle={onConnectWebBle}
              onReconnectWebBle={onReconnectWebBle}
              onDisconnectWebBle={onDisconnectWebBle}
              onForgetWebBle={onForgetWebBle}
              onUseWebBle={onUseWebBle}
              onUseBridge={onUseBridge}
            />
          </div>
        </div>
      )}

      {/* Sub-tab 3: Terminal */}
      {subTab === 'terminal' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 px-3 py-2 border-b border-[#23262e] bg-[#0e0f12] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-[#141519] border border-[#262932] text-[11px]">
              {TERMINAL_SUB_TABS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onTermTabChange(st.id)}
                  className={`min-h-[28px] px-2.5 rounded-md transition-colors ${
                    termTab === st.id ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {termTab === 'console' && (
                <div className="flex items-center p-0.5 rounded-lg bg-[#141519] border border-[#262932] text-[10.5px]">
                  {LOG_FILTERS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onFilterChange(f)}
                      className={`min-h-[26px] px-2 rounded-md capitalize ${
                        filter === f ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
              {termTab !== 'hex' && termTab !== 'wire' && (
                <>
                  <button
                    type="button"
                    onClick={onCopyLog}
                    className="px-2 py-1 rounded bg-[#1c1e24] hover:bg-[#262932] text-[10.5px] text-[#cfd4de]"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={onClearLogs}
                    className="px-2 py-1 rounded bg-[#1c1e24] hover:bg-[#262932] text-[10.5px] text-[#cfd4de]"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>
          <TopPanelTerminalTab
            termTab={termTab}
            telemetry={telemetry}
            filteredLogs={filteredLogs}
            cmdInput={cmdInput}
            listRef={listRef}
            inputRef={inputRef}
            onCmdInputChange={onCmdInputChange}
            onCmdKeyDown={onCmdKeyDown}
            onSubmitCommand={onSubmitCommand}
            onToast={onToast}
          />
        </div>
      )}

      {/* Sub-tab 4: Full Queue & Job History */}
      {subTab === 'queue' && (
        <TopPanelQueueTab
          jobs={jobs}
          onRepeatJob={onRepeatJob}
          onEditJob={onEditJob}
          onDeleteJob={onDeleteJob}
          onClearJobs={onClearJobs}
        />
      )}
    </div>
  );
};
