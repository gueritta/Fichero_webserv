import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ChevronDown,
  Copy,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { PacketTelemetry, StudioLogEntry } from '../utils/studioLog';
import { AnchoredPopover } from './shell/AnchoredPopover';
import {
  LOG_FILTERS,
  formatLogTime,
  type LogFilter,
  type TerminalSubTab,
} from './top-panel/topPanelConfig';
import { TopPanelTerminalTab } from './top-panel/TopPanelTerminalTab';

export type TerminalTab = TerminalSubTab;

const DRAWER_TABS: readonly { id: TerminalTab; label: string }[] = [
  { id: 'console', label: 'Console' },
  { id: 'wire', label: 'BT Wire' },
  { id: 'cli', label: 'Command' },
  { id: 'hex', label: 'Output / Hex' },
];

interface TerminalDrawerProps {
  open: boolean;
  height: number;
  expandedMobile: boolean;
  logs: StudioLogEntry[];
  telemetry: PacketTelemetry | null;
  cliHistory: string[];
  onClose: () => void;
  onResize: (height: number) => void;
  onToggleExpandMobile: () => void;
  onClearLogs: () => void;
  onRunCommand: (cmd: string) => void;
  onToast: (msg: string) => void;
}


export const TerminalDrawer: React.FC<TerminalDrawerProps> = ({
  open,
  height,
  expandedMobile,
  logs,
  telemetry,
  cliHistory,
  onClose,
  onResize,
  onToggleExpandMobile,
  onClearLogs,
  onRunCommand,
  onToast,
}) => {
  const [tab, setTab] = useState<TerminalTab>('console');
  const [filter, setFilter] = useState<LogFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [cmdInput, setCmdInput] = useState('');
  const [histIdx, setHistIdx] = useState<number>(-1);
  const [draftBeforeHist, setDraftBeforeHist] = useState('');
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ y: number; h: number } | null>(null);
  const tabMenuRef = useRef<HTMLDivElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'warn') return logs.filter((l) => l.level === 'warn' || l.level === 'error');
    return logs.filter((l) => l.level === 'error');
  }, [logs, filter]);

  const warnCount = useMemo(() => logs.filter((l) => l.level === 'warn').length, [logs]);
  const errorCount = useMemo(() => logs.filter((l) => l.level === 'error').length, [logs]);

  useEffect(() => {
    if (!open || !autoScroll || tab === 'hex' || tab === 'wire') return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [filteredLogs.length, open, autoScroll, tab]);

  useEffect(() => {
    if (open && tab === 'cli') {
      const t = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [open, tab]);

  if (!open) return null;

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, h: height };
  };

  const handlePointerMoveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const delta = dragStartRef.current.y - e.clientY;
    const maxH = Math.max(220, Math.floor(window.innerHeight * 0.65));
    const nextH = Math.max(120, Math.min(maxH, dragStartRef.current.h + delta));
    onResize(nextH);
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
      aria-label="Studio Terminal"
      className="fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col bg-[#0e0f12] text-[#d5d9e2] select-text overflow-hidden pb-safe"
    >

      {/* Header bar (zero horizontal scroll) */}
      <div className="h-10 shrink-0 px-2.5 sm:px-3 border-b border-[#23262e] bg-[#141519] flex items-center justify-between gap-2 relative z-20">
        {/* Narrow tab dropdown (< 640px) */}
        <div ref={tabMenuRef} className="relative sm:hidden min-w-0">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={tabMenuOpen}
            onClick={() => setTabMenuOpen((v) => !v)}
            className="min-h-[32px] px-2.5 rounded-md bg-[#262932] text-white text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
            <span>{tab === 'console' ? 'Console' : tab === 'wire' ? 'BT Wire' : tab === 'cli' ? 'Command' : 'Output / Hex'}</span>
            {tab === 'console' && (errorCount > 0 || warnCount > 0) && (
              <span
                className={`font-mono text-[9px] px-1 rounded ${
                  errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
              </span>
            )}
            <ChevronDown className={`w-3.5 h-3.5 text-[#98a0ae] transition-transform duration-150 ${tabMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnchoredPopover
            open={tabMenuOpen}
            onClose={() => setTabMenuOpen(false)}
            containerRef={tabMenuRef}
            align="left"
            side="top"
            role="menu"
            ariaLabel="Switch terminal tab"
            className="w-[196px] p-1.5"
          >
            {DRAWER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setTabMenuOpen(false);
                  setTab(t.id);
                }}
                className={`w-full min-h-[40px] px-3 rounded-lg flex items-center justify-between text-[12px] font-medium ${
                  tab === t.id ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
                }`}
              >
                <span>{t.label}</span>
                {t.id === 'console' && (errorCount > 0 || warnCount > 0) && (
                  <span
                    className={`font-mono text-[9.5px] px-1.5 py-0.5 rounded ${
                      errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
                  </span>
                )}
              </button>
            ))}
          </AnchoredPopover>
        </div>

        {/* Desktop inline tabs (>= 640px) */}
        <div className="hidden sm:flex items-center gap-1 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-[#e85d2a] mr-1 shrink-0" />
          {DRAWER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-[#262932] text-white'
                  : 'text-[#8e96a6] hover:text-[#eceef2]'
              }`}
            >
              {t.label}
              {t.id === 'console' && (errorCount > 0 || warnCount > 0) && (
                <span
                  className={`ml-1.5 font-mono text-[9px] px-1 rounded ${
                    errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Desktop inline filters and actions */}
          {tab === 'console' && (
            <div className="hidden sm:flex items-center p-0.5 rounded bg-[#0e0f12] border border-[#262932] text-[10px]">
              {LOG_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-1.5 py-0.5 rounded capitalize transition-colors ${
                    filter === f ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-[#eceef2]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          {tab !== 'hex' && tab !== 'wire' && (
            <div className="hidden sm:flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                title={autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
                className={`p-1 rounded transition-colors ${
                  autoScroll ? 'text-[#e85d2a] bg-[#e85d2a]/10' : 'text-[#7f8796] hover:text-white'
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCopyLog}
                title="Copy log output"
                className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClearLogs}
                title="Clear console"
                className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Narrow actions overflow menu (< 640px) */}
          {tab !== 'hex' && tab !== 'wire' && (
            <div ref={actionsMenuRef} className="relative sm:hidden">
              <button
                type="button"
                title="Terminal actions"
                aria-label="Terminal actions"
                aria-haspopup="menu"
                aria-expanded={actionsMenuOpen}
                onClick={() => setActionsMenuOpen((v) => !v)}
                className="p-1.5 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              <AnchoredPopover
                open={actionsMenuOpen}
                onClose={() => setActionsMenuOpen(false)}
                containerRef={actionsMenuRef}
                align="right"
                side="top"
                role="menu"
                ariaLabel="Terminal actions"
                className="w-[216px] p-1.5"
              >
                {tab === 'console' && (
                  <>
                    <div className="grid grid-cols-3 gap-1 pb-1.5">
                      {LOG_FILTERS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            setFilter(f);
                            setActionsMenuOpen(false);
                          }}
                          className={`min-h-[36px] rounded text-[11px] font-medium capitalize ${
                            filter === f ? 'bg-[#e85d2a]/20 text-white' : 'bg-[#22252d] text-[#a2a8b4]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <div className="my-1 border-t border-[#292c34]" />
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAutoScroll((v) => !v);
                    setActionsMenuOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg flex items-center justify-between text-[12px] hover:bg-[#262932]"
                >
                  <span>Auto-scroll</span>
                  <span className={autoScroll ? 'text-[#e85d2a]' : 'text-[#7f8796]'}>{autoScroll ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    handleCopyLog();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg flex items-center gap-2 text-[12px] hover:bg-[#262932]"
                >
                  <Copy className="w-3.5 h-3.5 text-[#98a0ae]" />
                  Copy log
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onClearLogs();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg flex items-center gap-2 text-[12px] text-[#ffb090] hover:bg-[#e85d2a]/15"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#e85d2a]" />
                  Clear console
                </button>
              </AnchoredPopover>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Close terminal (Ctrl+`)"
            aria-label="Close terminal"
            className="min-h-[32px] px-2 rounded-md text-[#c5cbd6] hover:text-white hover:bg-[#242731] flex items-center gap-1.5 text-[11.5px] font-medium"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <TopPanelTerminalTab
        termTab={tab}
        telemetry={telemetry}
        filteredLogs={filteredLogs}
        cmdInput={cmdInput}
        listRef={listRef}
        inputRef={inputRef}
        onCmdInputChange={setCmdInput}
        onCmdKeyDown={handleKeyDown}
        onSubmitCommand={submitCommand}
        onToast={onToast}
      />
    </section>
  );
};
