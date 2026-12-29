import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DitherMode,
  FontRef,
  HistoryNode,
  PreviewQuality,
  PrintJob,
  ServerAssetRecord,
  TopPanelTab,
} from '../types/studio';
import type { PacketTelemetry, StudioLogEntry } from '../utils/studioLog';
import {
  TOP_PANEL_MAX_HEIGHT_RATIO,
  TOP_PANEL_MIN_HEIGHT_PX,
  TOP_PANEL_MIN_MAX_HEIGHT_PX,
  formatLogTime,
  type LogFilter,
  type TerminalSubTab,
} from './top-panel/topPanelConfig';
import { TopPanelHeader } from './top-panel/TopPanelHeader';
import { TopPanelHistoryTab } from './top-panel/TopPanelHistoryTab';
import { TopPanelQueueTab } from './top-panel/TopPanelQueueTab';
import { TopPanelTerminalTab } from './top-panel/TopPanelTerminalTab';
import { TopPanelSettingsTab } from './top-panel/TopPanelSettingsTab';

interface TopPanelProps {
  open: boolean;
  activeTab: TopPanelTab;
  height: number;
  expandedMobile: boolean;
  logs: StudioLogEntry[];
  telemetry: PacketTelemetry | null;
  cliHistory: string[];
  historyNodes: HistoryNode[];
  activeHistoryId: string | null;
  jobs: PrintJob[];
  terminalAlert: boolean;
  onTabChange: (tab: TopPanelTab) => void;
  onResize: (height: number) => void;
  onToggleExpandMobile: () => void;
  onClose: () => void;
  onClearLogs: () => void;
  onRunCommand: (cmd: string) => void;
  onRestoreHistoryNode: (node: HistoryNode) => void;
  onRepeatJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
  defaultDither: DitherMode;
  sceneDither: DitherMode;
  previewQuality: PreviewQuality;
  serverAssets: ServerAssetRecord[];
  unreferencedAssetCount: number;
  onChangeDefaultDither: (mode: DitherMode) => void;
  onChangePreviewQuality: (quality: PreviewQuality) => void;
  onUploadFont: (file: File) => Promise<FontRef | null>;
  onUploadImage: (file: File) => Promise<void>;
  onRunAssetGc: () => void;
  onToast: (msg: string) => void;
}


export const TopPanel: React.FC<TopPanelProps> = ({
  open,
  activeTab,
  height,
  expandedMobile,
  logs,
  telemetry,
  cliHistory,
  historyNodes,
  activeHistoryId,
  jobs,
  terminalAlert,
  onTabChange,
  onResize,
  onToggleExpandMobile,
  onClose,
  onClearLogs,
  onRunCommand,
  onRestoreHistoryNode,
  onRepeatJob,
  onDeleteJob,
  onClearJobs,
  defaultDither,
  sceneDither,
  previewQuality,
  serverAssets,
  unreferencedAssetCount,
  onChangeDefaultDither,
  onChangePreviewQuality,
  onUploadFont,
  onUploadImage,
  onRunAssetGc,
  onToast,
}) => {
  const [termTab, setTermTab] = useState<TerminalSubTab>('console');
  const [filter, setFilter] = useState<LogFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [cmdInput, setCmdInput] = useState('');
  const [histIdx, setHistIdx] = useState(-1);
  const [draftBeforeHist, setDraftBeforeHist] = useState('');
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [termMoreOpen, setTermMoreOpen] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ y: number; h: number } | null>(null);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'warn') return logs.filter((l) => l.level === 'warn' || l.level === 'error');
    return logs.filter((l) => l.level === 'error');
  }, [logs, filter]);

  const warnCount = useMemo(() => logs.filter((l) => l.level === 'warn').length, [logs]);
  const errorCount = useMemo(() => logs.filter((l) => l.level === 'error').length, [logs]);
  const orderedHistory = useMemo(() => [...historyNodes].reverse(), [historyNodes]);

  useEffect(() => {
    if (!open || activeTab !== 'terminal' || !autoScroll || termTab === 'hex') return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [filteredLogs.length, open, activeTab, autoScroll, termTab]);

  useEffect(() => {
    if (open && activeTab === 'terminal' && termTab === 'cli') {
      const t = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [open, activeTab, termTab]);

  if (!open) return null;

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, h: height };
  };

  const handlePointerMoveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const delta = e.clientY - dragStartRef.current.y;
    const maxH = Math.max(
      TOP_PANEL_MIN_MAX_HEIGHT_PX,
      Math.floor(window.innerHeight * TOP_PANEL_MAX_HEIGHT_RATIO)
    );
    onResize(Math.max(TOP_PANEL_MIN_HEIGHT_PX, Math.min(maxH, dragStartRef.current.h + delta)));
  };

  const handlePointerUpResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragStartRef.current = null;
  };

  const handleCopyLog = async () => {
    const text = filteredLogs
      .map((l) => {
        const t = formatLogTime(l.ts);
        return `[${t}] [${l.level.toUpperCase()}] [${l.source}] ${l.message}${l.detail ? ` — ${l.detail}` : ''}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || '(empty log)');
      onToast('Copied console log');
    } catch {
      onToast('Clipboard unavailable');
    }
  };

  const submitCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmdInput.trim();
    if (!raw) return;
    onRunCommand(raw);
    setCmdInput('');
    setHistIdx(-1);
    setDraftBeforeHist('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cliHistory.length === 0) return;
      if (histIdx === -1) {
        setDraftBeforeHist(cmdInput);
        setHistIdx(0);
        setCmdInput(cliHistory[0]);
      } else if (histIdx < cliHistory.length - 1) {
        const next = histIdx + 1;
        setHistIdx(next);
        setCmdInput(cliHistory[next]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === -1) return;
      if (histIdx === 0) {
        setHistIdx(-1);
        setCmdInput(draftBeforeHist);
      } else {
        const next = histIdx - 1;
        setHistIdx(next);
        setCmdInput(cliHistory[next]);
      }
    }
  };

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Device Panel"
      className="fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col bg-[#111216] text-[#d5d9e2] overflow-hidden pb-safe"
    >
      <TopPanelHeader
        activeTab={activeTab}
        termTab={termTab}
        filter={filter}
        autoScroll={autoScroll}
        expandedMobile={expandedMobile}
        historyCount={historyNodes.length}
        jobCount={jobs.length}
        warnCount={warnCount}
        errorCount={errorCount}
        terminalAlert={terminalAlert}
        tabMenuOpen={tabMenuOpen}
        termMoreOpen={termMoreOpen}
        onTabChange={onTabChange}
        onTermTabChange={setTermTab}
        onFilterChange={setFilter}
        onToggleAutoScroll={() => setAutoScroll((v) => !v)}
        onCopyLog={handleCopyLog}
        onClearLogs={onClearLogs}
        onToggleExpandMobile={onToggleExpandMobile}
        onClose={onClose}
        onToggleTabMenu={() => setTabMenuOpen((v) => !v)}
        onCloseTabMenu={() => setTabMenuOpen(false)}
        onToggleTermMore={() => setTermMoreOpen((v) => !v)}
        onCloseTermMore={() => setTermMoreOpen(false)}
      />

      {/* PANEL CONTENT */}
      {activeTab === 'history' && (
        <TopPanelHistoryTab
          orderedHistory={orderedHistory}
          activeHistoryId={activeHistoryId}
          onRestoreHistoryNode={onRestoreHistoryNode}
        />
      )}

      {activeTab === 'queue' && (
        <TopPanelQueueTab
          jobs={jobs}
          onRepeatJob={onRepeatJob}
          onDeleteJob={onDeleteJob}
          onClearJobs={onClearJobs}
        />
      )}

      {activeTab === 'terminal' && (
        <TopPanelTerminalTab
          termTab={termTab}
          telemetry={telemetry}
          filteredLogs={filteredLogs}
          cmdInput={cmdInput}
          listRef={listRef}
          inputRef={inputRef}
          onCmdInputChange={setCmdInput}
          onCmdKeyDown={handleKeyDown}
          onSubmitCommand={submitCommand}
        />
      )}

      {activeTab === 'settings' && (
        <TopPanelSettingsTab
          defaultDither={defaultDither}
          sceneDither={sceneDither}
          previewQuality={previewQuality}
          serverAssets={serverAssets}
          unreferencedAssetCount={unreferencedAssetCount}
          onChangeDefaultDither={onChangeDefaultDither}
          onChangePreviewQuality={onChangePreviewQuality}
          onUploadFont={onUploadFont}
          onUploadImage={onUploadImage}
          onRunAssetGc={onRunAssetGc}
        />
      )}
    </section>
  );
};
