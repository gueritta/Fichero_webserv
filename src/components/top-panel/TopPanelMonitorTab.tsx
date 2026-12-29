import React, { useEffect, useMemo, useState } from 'react';
import {
  ROLL_FEED_DEFAULT_MM,
  ROLL_FEED_OPTIONS,
  ROLL_FEED_STORAGE_KEY,
} from '../../constants/machineConfig';
import type { RollFeedState } from '../../hooks/usePrinterAndQueue';
import type { PrinterStatus, PrintJob, RollTrackerState } from '../../types/studio';
import type { BleConnectPhase, BleDeviceSummary } from '../../utils/printerClient';
import { getRemainingLengthMm } from '../../utils/rollTracker';
import type { PacketTelemetry, StudioLogEntry } from '../../utils/studioLog';
import { PrinterConnectionPanel } from '../common/PrinterConnectionPanel';
import { formatFeedMm } from './formatters';
import { ActiveJobConsole } from './monitor/ActiveJobConsole';
import { HardwareSpecsCard } from './monitor/HardwareSpecsCard';
import { MonitorKpiStrip } from './monitor/MonitorKpiStrip';
import { MonitorSubNav } from './monitor/MonitorSubNav';
import { OfflineQuickConnectBanner } from './monitor/OfflineQuickConnectBanner';
import { RecentActivityCard } from './monitor/RecentActivityCard';
import { RollFeedBar } from './monitor/RollFeedBar';
import { UpcomingQueueCard } from './monitor/UpcomingQueueCard';
import { TopPanelQueueTab } from './TopPanelQueueTab';
import { TopPanelTerminalTab } from './TopPanelTerminalTab';
import {
  LOG_FILTERS,
  TERMINAL_SUB_TABS,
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
  cliHistory?: string[];
  listRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onTermTabChange: (st: TerminalSubTab) => void;
  onFilterChange: (f: LogFilter) => void;
  onClearLogs: () => void;
  onCopyLog: () => void;
  onCmdInputChange: (val: string) => void;
  onCmdKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onRunCommand?: (cmd: string) => void;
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

function loadPreferredFeedMm(): number {
  try {
    const raw = Number(localStorage.getItem(ROLL_FEED_STORAGE_KEY));
    if (ROLL_FEED_OPTIONS.some((o) => o.mm === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return ROLL_FEED_DEFAULT_MM;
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
  cliHistory,
  listRef,
  inputRef,
  onTermTabChange,
  onFilterChange,
  onClearLogs,
  onCopyLog,
  onCmdInputChange,
  onCmdKeyDown,
  onSubmitCommand,
  onRunCommand,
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
  const isPrinterOnline = printer.connected || (transportKind === 'webble' && webBleConnected);
  const canMoveRoll = (isPrinterOnline || debugMode) && !isFeeding && activeJob?.status !== 'printing';

  const upcomingQueue = useMemo(() => jobs.filter((j) => j.status === 'queued'), [jobs]);
  const completedCount = useMemo(
    () => jobs.filter((j) => j.status === 'sent' || j.status === 'exported').length,
    [jobs]
  );
  const recentLogs = useMemo(() => filteredLogs.slice(-5).reverse(), [filteredLogs]);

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

  const transportLabel = transportKind === 'webble' ? 'Web Bluetooth' : 'HTTP / WiFi bridge';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0d0e11]">
      <MonitorSubNav
        subTab={subTab}
        termTab={termTab}
        upcomingCount={upcomingQueue.length}
        machineLabel={machineLabel}
        machineDotClass={machineDotClass}
        machineBadgeClass={machineBadgeClass}
        activeJobElapsedSec={activeJobElapsedSec}
        hasActiveJob={Boolean(activeJob)}
        onSubTabChange={setSubTab}
        onTermTabChange={onTermTabChange}
        onPollNow={onPollNow}
      />

      {subTab === 'overview' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5">
          <div className="max-w-6xl mx-auto space-y-4">
            <RollFeedBar
              remainingMm={remainingMm}
              feedMm={feedMm}
              selectedFeedLabel={selectedFeedLabel}
              rollFeedState={rollFeedState}
              isPrinterOnline={isPrinterOnline}
              canMoveRoll={canMoveRoll}
              activeJobPrinting={activeJob?.status === 'printing'}
              onChangeFeedMm={handleChangeFeedMm}
              onFeedRoll={onFeedRoll}
              onStopFeed={onStopFeed}
              onOpenLinkTab={() => setSubTab('link')}
            />

            {(!isPrinterOnline || debugMode) && (
              <OfflineQuickConnectBanner
                transportKind={transportKind}
                webBleSupported={webBleSupported}
                bleBusy={bleBusy}
                bleDetail={bleDetail}
                bleError={bleError}
                rememberedBleDevices={rememberedBleDevices}
                onConnectWebBle={onConnectWebBle}
                onReconnectWebBle={onReconnectWebBle}
                onOpenLinkTab={() => setSubTab('link')}
              />
            )}

            <MonitorKpiStrip
              machineLabel={machineLabel}
              machineDotClass={machineDotClass}
              transportLabel={transportLabel}
              lastChecked={printer.lastChecked}
              batteryPct={printer.batteryPct}
              lowBattery={lowBattery}
              batteryHistory={printer.batteryHistory}
              remainingMm={remainingMm}
              rollPct={rollPct}
              rollName={rollTracker.rollName}
              upcomingCount={upcomingQueue.length}
              completedCount={completedCount}
              onOpenQueueTab={() => setSubTab('queue')}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 space-y-4">
                <ActiveJobConsole
                  activeJob={activeJob}
                  activeJobElapsedSec={activeJobElapsedSec}
                  onPauseResumeJob={onPauseResumeJob}
                  onAbortJob={onAbortJob}
                  onAbortAndEditJob={onAbortAndEditJob}
                  onDismissActiveJob={onDismissActiveJob}
                />

                <RecentActivityCard
                  recentLogs={recentLogs}
                  onOpenTerminalTab={() => setSubTab('terminal')}
                />
              </div>

              <div className="lg:col-span-5 space-y-4">
                <UpcomingQueueCard
                  upcomingQueue={upcomingQueue}
                  totalJobCount={jobs.length}
                  onOpenQueueTab={() => setSubTab('queue')}
                  onEditJob={onEditJob}
                  onDeleteJob={onDeleteJob}
                />

                <HardwareSpecsCard
                  model={bleDeviceName || printer.model}
                  firmware={printer.firmware}
                  serial={printer.serial}
                  shutTimeMin={printer.shutTimeMin}
                  onConfigure={() => setSubTab('link')}
                />
              </div>
            </div>
          </div>
        </div>
      )}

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

      {subTab === 'terminal' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {(termTab === 'console' || termTab === 'cli') && (
            <div className="shrink-0 px-3 py-1.5 border-b border-[#23262e] bg-[#0e0f12] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#98a0ae]">
                {TERMINAL_SUB_TABS.find((t) => t.id === termTab)?.description}
              </span>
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
              </div>
            </div>
          )}
          <TopPanelTerminalTab
            termTab={termTab}
            telemetry={telemetry}
            filteredLogs={filteredLogs}
            cmdInput={cmdInput}
            cliHistory={cliHistory}
            listRef={listRef}
            inputRef={inputRef}
            onCmdInputChange={onCmdInputChange}
            onCmdKeyDown={onCmdKeyDown}
            onSubmitCommand={onSubmitCommand}
            onRunCommand={onRunCommand}
            onToast={onToast}
          />
        </div>
      )}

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
