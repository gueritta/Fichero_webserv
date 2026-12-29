import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Binary,
  Check,
  ChevronDown,
  Command,
  Gauge,
  ListOrdered,
  Radio,
  RefreshCw,
  ScrollText,
  Terminal,
  Wifi,
} from 'lucide-react';
import { TERMINAL_SUB_TABS, type TerminalSubTab } from '../../../constants/machineConfig';
import { formatElapsed } from '../formatters';
import type { MonitorSubTab } from '../TopPanelMonitorTab';

export interface MonitorSubNavProps {
  subTab: MonitorSubTab;
  termTab?: TerminalSubTab;
  upcomingCount: number;
  machineLabel: string;
  machineDotClass: string;
  machineBadgeClass: string;
  activeJobElapsedSec: number;
  hasActiveJob: boolean;
  onSubTabChange: (tab: MonitorSubTab) => void;
  onTermTabChange?: (st: TerminalSubTab) => void;
  onPollNow: () => void;
}

function getTerminalTabIcon(id: TerminalSubTab) {
  if (id === 'wire') return <Radio className="w-4 h-4 text-[#e85d2a] shrink-0" />;
  if (id === 'cli') return <Command className="w-4 h-4 text-sky-400 shrink-0" />;
  if (id === 'hex') return <Binary className="w-4 h-4 text-violet-400 shrink-0" />;
  return <ScrollText className="w-4 h-4 text-emerald-400 shrink-0" />;
}

export const MonitorSubNav: React.FC<MonitorSubNavProps> = ({
  subTab,
  termTab = 'console',
  upcomingCount,
  machineLabel,
  machineDotClass,
  machineBadgeClass,
  activeJobElapsedSec,
  hasActiveJob,
  onSubTabChange,
  onTermTabChange,
  onPollNow,
}) => {
  const [termMenuOpen, setTermMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const termBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeTermMeta =
    TERMINAL_SUB_TABS.find((t) => t.id === termTab) ?? TERMINAL_SUB_TABS[0];

  useEffect(() => {
    if (!termMenuOpen) return;

    const updatePosition = () => {
      const btn = termBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 264;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
      setMenuPos({ top: rect.bottom + 6, left });
    };

    updatePosition();

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (termBtnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setTermMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setTermMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
    };
  }, [termMenuOpen]);

  const selectTerminalMode = (id: TerminalSubTab) => {
    onTermTabChange?.(id);
    onSubTabChange('terminal');
    setTermMenuOpen(false);
  };

  return (
    <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-[#20232b] bg-[#141519] flex items-center justify-between gap-2 overflow-x-auto">
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={() => {
            setTermMenuOpen(false);
            onSubTabChange('overview');
          }}
          className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
            subTab === 'overview'
              ? 'bg-[#e85d2a]/15 text-white border border-[#e85d2a]/40'
              : 'text-[#8e96a6] hover:text-white hover:bg-[#1f222a] border border-transparent'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTermMenuOpen(false);
            onSubTabChange('link');
          }}
          className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
            subTab === 'link'
              ? 'bg-[#e85d2a]/15 text-white border border-[#e85d2a]/40'
              : 'text-[#8e96a6] hover:text-white hover:bg-[#1f222a] border border-transparent'
          }`}
        >
          <Wifi className="w-3.5 h-3.5" />
          <span>Network &amp; Link</span>
        </button>

        {/* Terminal with integrated tool dropdown */}
        <button
          ref={termBtnRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={termMenuOpen}
          onClick={() => setTermMenuOpen((v) => !v)}
          className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
            subTab === 'terminal' || termMenuOpen
              ? 'bg-[#e85d2a]/15 text-white border border-[#e85d2a]/40'
              : 'text-[#8e96a6] hover:text-white hover:bg-[#1f222a] border border-transparent'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>{subTab === 'terminal' ? `Terminal · ${activeTermMeta.label}` : 'Terminal'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#98a0ae] transition-transform duration-150 ${
              termMenuOpen ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            setTermMenuOpen(false);
            onSubTabChange('queue');
          }}
          className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
            subTab === 'queue'
              ? 'bg-[#e85d2a]/15 text-white border border-[#e85d2a]/40'
              : 'text-[#8e96a6] hover:text-white hover:bg-[#1f222a] border border-transparent'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Queue</span>
          {upcomingCount > 0 && (
            <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-[#e85d2a] text-white leading-none">
              {upcomingCount}
            </span>
          )}
        </button>
      </div>

      {termMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Terminal tools"
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[80] w-[264px] max-w-[calc(100vw-16px)] p-1.5 rounded-xl bg-[#1b1d23]/98 backdrop-blur-md border border-[#323642] shadow-2xl shadow-black/70 text-[#eceef2] animate-popover-in"
          >
            <div className="px-2.5 py-1 text-[10.5px] text-[#7f8796]">Terminal tools</div>
            {TERMINAL_SUB_TABS.map((item) => {
              const isSelected = subTab === 'terminal' && termTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => selectTerminalMode(item.id)}
                  className={`w-full px-2.5 py-2 rounded-lg flex items-start justify-between gap-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#e85d2a]/15 text-white'
                      : 'hover:bg-[#262932] text-[#d5d9e2]'
                  }`}
                >
                  <span className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5">{getTerminalTabIcon(item.id)}</span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium leading-tight">
                        {item.label}
                      </span>
                      <span className="block text-[10.5px] text-[#8e96a6] leading-snug mt-0.5">
                        {item.description}
                      </span>
                    </span>
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#e85d2a] shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}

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
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${machineBadgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${machineDotClass}`} />
          <span>{machineLabel}</span>
          {hasActiveJob && (
            <span className="font-mono tabular-nums text-[10.5px] opacity-90">
              · {formatElapsed(activeJobElapsedSec)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
