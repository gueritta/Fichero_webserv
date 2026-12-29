import React, { useRef } from 'react';
import {
  Activity,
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
  deviceLabel?: string;
  hasActiveJob?: boolean;
  activeJobPaused?: boolean;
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
  deviceLabel = 'Fichero Device',
  hasActiveJob = false,
  activeJobPaused = false,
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

  const isMonitorGroup =
    activeTab === 'monitor' || activeTab === 'queue' || activeTab === 'terminal';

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
          {isMonitorGroup && <Activity className="w-3.5 h-3.5 shrink-0 text-[#e85d2a]" />}
          {activeTab === 'history' && <History className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          {activeTab === 'settings' && <Settings className="w-3.5 h-3.5 shrink-0 text-[#c5cbd6]" />}
          <span className={`${isMonitorGroup ? 'font-mono' : 'capitalize'} truncate max-w-[160px]`}>
            {isMonitorGroup ? deviceLabel : activeTab}
          </span>
          {hasActiveJob && isMonitorGroup && (
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeJobPaused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
              }`}
            />
          )}
          {activeTab === 'history' && (
            <span className="font-mono tabular-nums text-[10.5px] text-[#98a0ae]">({historyCount})</span>
          )}
          {isMonitorGroup && (errorCount > 0 || warnCount > 0) && (
            <span
              className={`font-mono text-[9.5px] px-1 py-0.5 rounded ${
                errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
            </span>
          )}
          {!isMonitorGroup && terminalAlert && (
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
          className="w-[236px] max-w-[calc(100vw-20px)] p-1.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTabMenu();
              onTabChange('monitor');
            }}
            className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-2 text-[12.5px] font-medium ${
              isMonitorGroup ? 'bg-[#e85d2a]/15 text-white' : 'text-[#d5d9e2] hover:bg-[#262932]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Activity className="w-4 h-4 text-[#e85d2a] shrink-0" />
              <span className="font-mono truncate">{deviceLabel}</span>
            </span>
            {hasActiveJob ? (
              <span
                className={`text-[10px] font-mono shrink-0 ${
                  activeJobPaused ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {activeJobPaused ? 'Paused' : 'Live'}
              </span>
            ) : jobCount > 0 ? (
              <span className="font-mono tabular-nums text-[11px] text-[#e85d2a] shrink-0">{jobCount}</span>
            ) : null}
          </button>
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
          onClick={() => onTabChange('monitor')}
          className={`min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors max-w-[240px] ${
            isMonitorGroup ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
          }`}
        >
          <Activity className={`w-3.5 h-3.5 shrink-0 ${isMonitorGroup ? 'text-[#e85d2a]' : ''}`} />
          <span className="font-mono truncate">{deviceLabel}</span>
          {hasActiveJob && (
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeJobPaused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
              }`}
            />
          )}
          {!hasActiveJob && terminalAlert && !isMonitorGroup && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          )}
          {(errorCount > 0 || warnCount > 0) && (
            <span
              className={`ml-0.5 font-mono text-[9.5px] px-1.5 py-0.5 rounded shrink-0 ${
                errorCount > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {errorCount > 0 ? `${errorCount}E` : `${warnCount}W`}
            </span>
          )}
        </button>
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
