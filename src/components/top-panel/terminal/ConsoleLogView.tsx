import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CornerDownLeft, History, Play, Terminal, X } from 'lucide-react';
import {
  CLI_COMMANDS,
  filterCliCommands,
  type CliCategory,
  type CliCommandSpec,
} from '../../../constants/cliCommands';
import { LEVEL_BADGE, SOURCE_COLOR } from '../../../constants/machineConfig';
import type { StudioLogEntry } from '../../../utils/studioLog';
import { formatLogTime } from '../formatters';

export interface ConsoleLogViewProps {
  mode: 'console' | 'cli';
  filteredLogs: StudioLogEntry[];
  cmdInput: string;
  cliHistory?: string[];
  listRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onCmdInputChange: (val: string) => void;
  onCmdKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onRunCommand?: (cmd: string) => void;
}

const CLI_CATEGORIES: readonly ('All' | CliCategory)[] = [
  'All',
  'Printer',
  'Presets',
  'Canvas',
  'Jobs',
  'System',
];

type DropdownPanelMode = 'closed' | 'commands' | 'history';

export const ConsoleLogView: React.FC<ConsoleLogViewProps> = ({
  mode,
  filteredLogs,
  cmdInput,
  cliHistory = [],
  listRef,
  inputRef,
  onCmdInputChange,
  onCmdKeyDown,
  onSubmitCommand,
  onRunCommand,
}) => {
  const [dropdownMode, setDropdownMode] = useState<DropdownPanelMode>('closed');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CliCategory>('All');
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const promptContainerRef = useRef<HTMLDivElement | null>(null);

  const matchingCommands = useMemo(() => {
    const base = filterCliCommands(cmdInput);
    if (categoryFilter === 'All') return base;
    return base.filter((c) => c.category === categoryFilter);
  }, [cmdInput, categoryFilter]);

  const matchingHistory = useMemo(() => {
    const q = cmdInput.trim().toLowerCase();
    if (!q) return cliHistory;
    return cliHistory.filter((h) => h.toLowerCase().includes(q));
  }, [cliHistory, cmdInput]);

  // Prefix ghost autocomplete (matches either history or command catalog)
  const ghostCompletion = useMemo(() => {
    const raw = cmdInput;
    if (!raw || raw.endsWith('  ')) return null;
    const lower = raw.toLowerCase();

    const cmdHit = CLI_COMMANDS.find((c) => {
      const target = c.insertText;
      return target.toLowerCase().startsWith(lower) && target.length > raw.length;
    });
    if (cmdHit) return cmdHit.insertText;

    const histHit = cliHistory.find(
      (h) => h.toLowerCase().startsWith(lower) && h.length > raw.length
    );
    return histHit ?? null;
  }, [cmdInput, cliHistory]);

  const visibleSuggestions: Array<
    | { kind: 'history'; text: string }
    | { kind: 'command'; spec: CliCommandSpec }
  > = useMemo(() => {
    if (dropdownMode === 'history') {
      return matchingHistory.map((text) => ({ kind: 'history', text }));
    }
    if (dropdownMode === 'commands') {
      const histItems = cmdInput.trim()
        ? matchingHistory.slice(0, 2).map((text) => ({ kind: 'history' as const, text }))
        : [];
      const cmdItems = matchingCommands.map((spec) => ({ kind: 'command' as const, spec }));
      return [...histItems, ...cmdItems];
    }
    return [];
  }, [dropdownMode, matchingHistory, matchingCommands, cmdInput]);

  // Close dropdown on outside pointer click
  useEffect(() => {
    if (dropdownMode === 'closed') return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (promptContainerRef.current && target && !promptContainerRef.current.contains(target)) {
        setDropdownMode('closed');
        setActiveIdx(-1);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    return () => document.removeEventListener('pointerdown', handleOutside, true);
  }, [dropdownMode]);

  const applySuggestion = (text: string, runNow = false) => {
    if (runNow && onRunCommand) {
      onRunCommand(text.trim());
      onCmdInputChange('');
      setDropdownMode('closed');
      setActiveIdx(-1);
      inputRef.current?.focus();
      return;
    }
    onCmdInputChange(text);
    setDropdownMode('closed');
    setActiveIdx(-1);
    inputRef.current?.focus();
  };

  const handlePromptInputChange = (val: string) => {
    onCmdInputChange(val);
    setActiveIdx(-1);
    if (val.trim().length > 0 && dropdownMode === 'closed') {
      setDropdownMode('commands');
    } else if (val.trim().length === 0 && dropdownMode === 'commands') {
      setDropdownMode('closed');
    }
  };

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && ghostCompletion) {
      e.preventDefault();
      onCmdInputChange(ghostCompletion);
      setActiveIdx(-1);
      return;
    }

    if (e.key === 'Escape' && dropdownMode !== 'closed') {
      e.preventDefault();
      e.stopPropagation();
      setDropdownMode('closed');
      setActiveIdx(-1);
      return;
    }

    if (dropdownMode !== 'closed' && visibleSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % visibleSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) =>
          prev <= 0 ? visibleSuggestions.length - 1 : prev - 1
        );
        return;
      }
      if (e.key === 'Enter' && activeIdx >= 0 && activeIdx < visibleSuggestions.length) {
        e.preventDefault();
        const picked = visibleSuggestions[activeIdx];
        if (picked.kind === 'history') {
          applySuggestion(picked.text, false);
        } else {
          applySuggestion(picked.spec.insertText, false);
        }
        return;
      }
    }

    onCmdKeyDown(e);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0e0f12]">
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed space-y-0.5 select-text"
      >
        {filteredLogs.length === 0 ? (
          <div className="text-[#6e7685] py-3 space-y-2">
            <div>
              {mode === 'cli'
                ? 'Interactive studio prompt — start typing to autocomplete, or pick from Commands / History below.'
                : 'No log entries matching current filter.'}
            </div>
            {mode === 'cli' && (
              <div className="flex flex-wrap gap-1.5 font-sans">
                {['status', 'ls', 'preset list', 'density 6', 'help'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => applySuggestion(sample, true)}
                    className="px-2 py-1 rounded bg-[#16181f] hover:bg-[#23262e] border border-[#252933] text-[11px] font-mono text-[#d5d9e2] transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          filteredLogs.map((entry) => (
            <div
              key={entry.id}
              className={`flex items-start gap-2 px-1 -mx-1 rounded ${
                entry.level === 'error'
                  ? 'bg-red-500/10'
                  : entry.level === 'warn'
                  ? 'bg-amber-500/5'
                  : ''
              }`}
            >
              <span className="text-[#5c6370] shrink-0 tabular-nums">
                {formatLogTime(entry.ts)}
              </span>
              <span className={`shrink-0 uppercase text-[10px] w-11 ${LEVEL_BADGE[entry.level]}`}>
                {entry.level === 'packet' ? 'pkt' : entry.level}
              </span>
              <span className={`shrink-0 w-14 ${SOURCE_COLOR[entry.source]}`}>
                [{entry.source}]
              </span>
              <span className="text-[#e4e7ee] break-words min-w-0">
                {entry.message}
                {entry.detail && <span className="text-[#8e96a6]"> · {entry.detail}</span>}
              </span>
            </div>
          ))
        )}
      </div>

      {mode === 'cli' && (
        <div ref={promptContainerRef} className="relative shrink-0 border-t border-[#23262e] bg-[#141519]">
          {/* Interactive Autocomplete & History Dropdown */}
          {dropdownMode !== 'closed' && (
            <div className="absolute left-2 right-2 bottom-full mb-1.5 z-40 rounded-xl bg-[#181a21] border border-[#2f3442] shadow-2xl shadow-black/75 overflow-hidden">
              <div className="px-2.5 py-1.5 border-b border-[#242834] flex flex-wrap items-center justify-between gap-2 bg-[#14161c]">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {dropdownMode === 'commands' ? (
                    CLI_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat);
                          setActiveIdx(-1);
                        }}
                        className={`px-2 py-0.5 rounded text-[10.5px] whitespace-nowrap transition-colors ${
                          categoryFilter === cat
                            ? 'bg-[#e85d2a] text-white'
                            : 'text-[#8e96a6] hover:text-white hover:bg-[#23262e]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))
                  ) : (
                    <span className="text-[11px] font-medium text-[#cfd4de] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#e85d2a]" />
                      Recent command history ({matchingHistory.length})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[#6d7584]">
                  <span className="hidden sm:inline">↑↓ navigate · Tab complete</span>
                  <button
                    type="button"
                    onClick={() => setDropdownMode('closed')}
                    aria-label="Close suggestions"
                    className="p-0.5 rounded text-[#8e96a6] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                {visibleSuggestions.length === 0 ? (
                  <div className="px-3 py-4 text-center text-[11px] text-[#7f8796]">
                    {dropdownMode === 'history'
                      ? 'No previous commands in history yet.'
                      : `No commands matching "${cmdInput}".`}
                  </div>
                ) : (
                  visibleSuggestions.map((item, idx) => {
                    const isFocused = idx === activeIdx;
                    if (item.kind === 'history') {
                      return (
                        <div
                          key={`hist-${item.text}-${idx}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors ${
                            isFocused ? 'bg-[#262a36]' : 'hover:bg-[#20232d]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => applySuggestion(item.text, false)}
                            className="flex-1 min-w-0 text-left flex items-center gap-2"
                          >
                            <History className="w-3 h-3 text-[#7f8796] shrink-0" />
                            <span className="font-mono text-[11.5px] text-[#eceef2] truncate">
                              {item.text}
                            </span>
                            <span className="text-[10px] text-[#6d7584] shrink-0">History</span>
                          </button>
                          {onRunCommand && (
                            <button
                              type="button"
                              onClick={() => applySuggestion(item.text, true)}
                              title="Run immediately"
                              className="px-1.5 py-0.5 rounded bg-[#262932] hover:bg-[#e85d2a] text-[10px] text-[#d5d9e2] hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors"
                            >
                              <Play className="w-2.5 h-2.5" />
                              Run
                            </button>
                          )}
                        </div>
                      );
                    }

                    const { spec } = item;
                    return (
                      <div
                        key={spec.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors ${
                          isFocused ? 'bg-[#262a36]' : 'hover:bg-[#20232d]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => applySuggestion(spec.insertText, false)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-[11.5px] font-medium text-[#ffb090] shrink-0">
                              {spec.syntax}
                            </span>
                            <span className="text-[10.5px] text-[#8e96a6] truncate">
                              {spec.summary}
                            </span>
                          </div>
                        </button>
                        {!spec.needsArg && onRunCommand ? (
                          <button
                            type="button"
                            onClick={() => applySuggestion(spec.insertText, true)}
                            title={`Run ${spec.syntax}`}
                            className="px-1.5 py-0.5 rounded bg-[#262932] hover:bg-[#e85d2a] text-[10px] text-[#d5d9e2] hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors"
                          >
                            <Play className="w-2.5 h-2.5" />
                            Run
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => applySuggestion(spec.insertText, false)}
                            className="px-1.5 py-0.5 rounded text-[10px] text-[#7f8796] hover:text-white shrink-0"
                          >
                            Insert
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Prompt Bar */}
          <form
            onSubmit={(e) => {
              setDropdownMode('closed');
              setActiveIdx(-1);
              onSubmitCommand(e);
            }}
            className="px-2.5 sm:px-3 py-1.5 flex items-center gap-1.5 font-mono text-[12px]"
          >
            <button
              type="button"
              onClick={() =>
                setDropdownMode((cur) => (cur === 'commands' ? 'closed' : 'commands'))
              }
              title="Browse interactive command list"
              className={`min-h-[30px] px-2 rounded-md border text-[10.5px] font-sans font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
                dropdownMode === 'commands'
                  ? 'border-[#e85d2a]/60 bg-[#e85d2a]/15 text-[#ffb090]'
                  : 'border-[#2a2e39] bg-[#1a1c23] text-[#c5cbd6] hover:text-white'
              }`}
            >
              <Terminal className="w-3 h-3 text-[#e85d2a]" />
              <span className="hidden sm:inline">Commands</span>
              <ChevronDown className="w-3 h-3 text-[#8e96a6]" />
            </button>

            <button
              type="button"
              onClick={() =>
                setDropdownMode((cur) => (cur === 'history' ? 'closed' : 'history'))
              }
              title="Browse command history"
              className={`min-h-[30px] px-2 rounded-md border text-[10.5px] font-sans font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
                dropdownMode === 'history'
                  ? 'border-[#e85d2a]/60 bg-[#e85d2a]/15 text-[#ffb090]'
                  : 'border-[#2a2e39] bg-[#1a1c23] text-[#c5cbd6] hover:text-white'
              }`}
            >
              <History className="w-3 h-3 text-[#8e96a6]" />
              <span className="hidden sm:inline">History</span>
              {cliHistory.length > 0 && (
                <span className="font-mono tabular-nums text-[10px] text-[#7f8796]">
                  {cliHistory.length}
                </span>
              )}
            </button>

            <span className="text-[#e85d2a] select-none shrink-0 ml-0.5">fichero&gt;</span>

            {/* Input with inline ghost completion overlay */}
            <div className="relative flex-1 min-w-0 flex items-center">
              {ghostCompletion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center font-mono text-[12px] whitespace-pre overflow-hidden"
                >
                  <span className="text-transparent">{cmdInput}</span>
                  <span className="text-[#5d6574]">
                    {ghostCompletion.slice(cmdInput.length)}
                  </span>
                </div>
              )}
              <input
                ref={inputRef}
                type="text"
                value={cmdInput}
                onChange={(e) => handlePromptInputChange(e.target.value)}
                onKeyDown={handlePromptKeyDown}
                placeholder="Type a command or click Commands…"
                spellCheck={false}
                autoComplete="off"
                className="relative z-10 w-full bg-transparent outline-none text-[#eceef2] placeholder:text-[#565d6a]"
              />
            </div>

            {ghostCompletion && (
              <button
                type="button"
                onClick={() => onCmdInputChange(ghostCompletion)}
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#1d2028] border border-[#2c313f] text-[9.5px] font-sans text-[#98a0ae] hover:text-white shrink-0"
                title="Accept autocomplete (Tab)"
              >
                Tab ⇥
              </button>
            )}

            <button
              type="submit"
              className="min-h-[30px] px-2.5 rounded-md bg-[#262932] hover:bg-[#e85d2a] text-[10.5px] font-sans font-medium text-white inline-flex items-center gap-1 transition-colors shrink-0"
            >
              <CornerDownLeft className="w-3 h-3" />
              <span>Run</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
