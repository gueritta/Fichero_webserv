import React, { useRef } from 'react';
import {
  ArrowDownToLine,
  ChevronDown,
  Copy,
  History,
  ListOrdered,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Settings,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { TopPanelTab } from '../../types/studio';
import { AnchoredPopover } from '../shell/AnchoredPopover';
import {
  LOG_FILTERS,
  TERMINAL_SUB_TABS,
  type LogFilter,
  type TerminalSubTab,
} from './topPanelConfig';

export interface TopPanelHeaderProps {
  activeTab: TopPanelTab;
  termTab: TerminalSubTab;
  filter: LogFilter;
  autoScroll: boolean;
  expandedMobile: boolean;
  historyCount: number;
  jobCount: number;
  warnCount: number;
  errorCount: number;
  terminalAlert: boolean;
  tabMenuOpen: boolean;
  termMoreOpen: boolean;
  onTabChange: (tab: TopPanelTab) => void;
  onTermTabChange: (st: TerminalSubTab) => void;
  onFilterChange: (f: LogFilter) => void;
  onToggleAutoScroll: () => void;
  onCopyLog: () => void;
  onClearLogs: () => void;
  onToggleExpandMobile: () => void;
  onClose: () => void;
  onToggleTabMenu: () => void;
  onCloseTabMenu: () => void;
  onToggleTermMore: () => void;
  onCloseTermMore: () => void;
}

export const TopPanelHeader: React.FC<TopPanelHeaderProps> = ({
  activeTab,
  termTab,
  filter,
  autoScroll,
  expandedMobile,
  historyCount,
  jobCount,
  warnCount,
  errorCount,
  terminalAlert,
  tabMenuOpen,
  termMoreOpen,
  onTabChange,
  onTermTabChange,
  onFilterChange,
  onToggleAutoScroll,
  onCopyLog,
  onClearLogs,
  onToggleExpandMobile,
  onClose,
  onToggleTabMenu,
  onCloseTabMenu,
  onToggleTermMore,
  onCloseTermMore,
}) => {
  const tabMenuRef = useRef<HTMLDivElement | null>(null);
  const termMoreRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="h-[48px] shrink-0 px-2.5 sm:px-3 border-b border-[#23262e] bg-[#141519] flex items-center justify-between gap-1.5 relative z-20">
      {/* Mobile Tab Dropdown (< 640px) */}
      <div ref={tabMenuRef} className="relative sm:hidden min-w-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={tabMenuOpen}
          onClick={onToggleTabMenu}
          className="min-h-[38px] px-2.5 rounded-lg bg-[#262932] text-white text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap max-w-full"
        >
          {activeTab === 'history' && <History className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          {activeTab === 'queue' && <ListOrdered className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          {activeTab === 'terminal' && <Terminal className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          {activeTab === 'settings' && <Settings className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          <span className="capitalize truncate">{activeTab}</span>
          {activeTab === 'history' && (
            <span className="font-mono tabular-nums text-[10.5px] text-[#98a0ae]">({historyCount})</span>
          )}
          {activeTab === 'queue' && (
            <span className={`font-mono tabular-nums text-[10.5px] ${jobCount > 0 ? 'text-[#e85d2a]' : 'text-[#98a0ae]'}`}>
              ({jobCount})
            </span>
          )}
          {activeTab === 'terminal' && (errorCount > 0 || warnCount > 0) && (
            <span
              className={`font-mono text-[9.5px] px-1 py-0.5 rounded ${
                errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
            </span>
          )}
          {activeTab !== 'terminal' && terminalAlert && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          )}
          <ChevronDown className={`w-3.5 h-3.5 text-[#98a0ae] shrink-0 transition-transform duration-150 ${tabMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        <AnchoredPopover
          open={tabMenuOpen}
          onClose={onCloseTabMenu}
          containerRef={tabMenuRef}
          align="left"
          side="bottom"
          role="menu"
          ariaLabel="Switch device panel tab"
          className="w-[216px] max-w-[calc(100vw-20px)] p-1.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTabMenu();
              onTabChange('history');
            }}
            className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium ${
              activeTab === 'history' ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-[#98a0ae]" />
              History
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#98a0ae]">{historyCount}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTabMenu();
              onTabChange('queue');
            }}
            className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium ${
              activeTab === 'queue' ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ListOrdered className="w-4 h-4 text-[#98a0ae]" />
              Queue
            </span>
            <span className={`font-mono tabular-nums text-[11px] ${jobCount > 0 ? 'text-[#e85d2a] font-semibold' : 'text-[#98a0ae]'}`}>
              {jobCount}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTabMenu();
              onTabChange('terminal');
            }}
            className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium ${
              activeTab === 'terminal' ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Terminal className="w-4 h-4 text-[#98a0ae]" />
              Terminal
            </span>
            {errorCount > 0 || warnCount > 0 ? (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                  errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
              </span>
            ) : terminalAlert ? (
              <span className="text-[11px] text-amber-400">Alert</span>
            ) : null}
          </button>
          <div className="my-1 border-t border-[#292c34]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTabMenu();
              onTabChange('settings');
            }}
            className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium ${
              activeTab === 'settings' ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Settings className="w-4 h-4 text-[#98a0ae]" />
              Settings
            </span>
          </button>
        </AnchoredPopover>
      </div>

      {/* Desktop Inline Tabs (>= 640px) */}
      <div className="hidden sm:flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => onTabChange('history')}
          className={`min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            activeTab === 'history' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>History</span>
          <span className="font-mono tabular-nums text-[10.5px] text-[#7f8796]">({historyCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('queue')}
          className={`min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            activeTab === 'queue' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Queue</span>
          <span className={`font-mono tabular-nums text-[10.5px] ${jobCount > 0 ? 'text-[#e85d2a]' : 'text-[#7f8796]'}`}>
            ({jobCount})
          </span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('terminal')}
          className={`relative min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            activeTab === 'terminal' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Terminal</span>
          {(errorCount > 0 || warnCount > 0) && (
            <span
              className={`ml-0.5 font-mono text-[9.5px] px-1.5 py-0.5 rounded ${
                errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
            </span>
          )}
          {terminalAlert && activeTab !== 'terminal' && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onTabChange('settings')}
          className={`min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            activeTab === 'settings' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Settings</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {activeTab === 'terminal' && (
          <>
            <div className="flex items-center p-0.5 rounded-lg bg-[#0e0f12] border border-[#262932] text-[11px]">
              {TERMINAL_SUB_TABS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onTermTabChange(st.id)}
                  className={`min-h-[30px] px-2 sm:px-2.5 rounded-md transition-colors ${
                    termTab === st.id ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Desktop inline Terminal actions (>= 640px) */}
            {termTab === 'console' && (
              <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#0e0f12] border border-[#262932] text-[11px]">
                {LOG_FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onFilterChange(f)}
                    className={`min-h-[30px] px-2.5 rounded-md capitalize ${
                      filter === f ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
            {termTab !== 'hex' && (
              <div className="hidden sm:flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={onToggleAutoScroll}
                  title={autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
                  className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center ${
                    autoScroll ? 'text-[#e85d2a] bg-[#e85d2a]/10' : 'text-[#7f8796] hover:text-white'
                  }`}
                >
                  <ArrowDownToLine className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCopyLog}
                  title="Copy log output"
                  className="min-w-[36px] min-h-[36px] rounded-lg text-[#8e96a6] hover:text-white hover:bg-[#242731] flex items-center justify-center"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClearLogs}
                  title="Clear log"
                  className="min-w-[36px] min-h-[36px] rounded-lg text-[#8e96a6] hover:text-white hover:bg-[#242731] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Mobile Terminal Overflow Menu (< 640px) */}
            {termTab !== 'hex' && (
              <div ref={termMoreRef} className="relative sm:hidden">
                <button
                  type="button"
                  title="Terminal options"
                  aria-label="Terminal options"
                  aria-haspopup="menu"
                  aria-expanded={termMoreOpen}
                  onClick={onToggleTermMore}
                  className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center relative ${
                    termMoreOpen ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white hover:bg-[#242731]'
                  }`}
                >
                  <MoreHorizontal className="w-4 h-4" />
                  {termTab === 'console' && filter !== 'all' && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#e85d2a]"
                    />
                  )}
                </button>

                <AnchoredPopover
                  open={termMoreOpen}
                  onClose={onCloseTermMore}
                  containerRef={termMoreRef}
                  align="right"
                  side="bottom"
                  role="menu"
                  ariaLabel="Terminal actions"
                  className="w-[228px] max-w-[calc(100vw-20px)] p-1.5"
                >
                  {termTab === 'console' && (
                    <>
                      <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-[#8e96a6]">
                        Log filter
                      </div>
                      <div className="grid grid-cols-3 gap-1 px-1 pb-1.5">
                        {LOG_FILTERS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              onFilterChange(f);
                              onCloseTermMore();
                            }}
                            className={`min-h-[38px] rounded-lg text-[12px] font-medium capitalize transition-colors ${
                              filter === f
                                ? 'bg-[#e85d2a]/20 text-white border border-[#e85d2a]/50'
                                : 'bg-[#22252d] text-[#a2a8b4] hover:text-white'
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
                      onToggleAutoScroll();
                      onCloseTermMore();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium hover:bg-[#262932]"
                  >
                    <span className="flex items-center gap-2.5">
                      <ArrowDownToLine className={`w-4 h-4 ${autoScroll ? 'text-[#e85d2a]' : 'text-[#98a0ae]'}`} />
                      Auto-scroll
                    </span>
                    <span className={`text-[11px] ${autoScroll ? 'text-[#e85d2a]' : 'text-[#7f8796]'}`}>
                      {autoScroll ? 'On' : 'Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseTermMore();
                      onCopyLog();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[12.5px] font-medium hover:bg-[#262932]"
                  >
                    <Copy className="w-4 h-4 text-[#98a0ae]" />
                    Copy log output
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseTermMore();
                      onClearLogs();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[12.5px] font-medium text-[#ffb090] hover:bg-[#e85d2a]/15"
                  >
                    <Trash2 className="w-4 h-4 text-[#e85d2a]" />
                    Clear log
                  </button>
                </AnchoredPopover>
              </div>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          title="Close device panel (Esc)"
          aria-label="Close device panel"
          className="min-h-[36px] px-2.5 rounded-lg text-[#c5cbd6] hover:text-white hover:bg-[#242731] border border-transparent hover:border-[#343844] flex items-center gap-1.5 text-[12px] font-medium transition-colors"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </div>
    </div>
  );
};
