import type { StudioLogEntry } from '../../utils/studioLog';

export type TerminalSubTab = 'console' | 'wire' | 'cli' | 'hex';
export type LogFilter = 'all' | 'warn' | 'error';

export const TERMINAL_SUB_TABS: readonly { id: TerminalSubTab; label: string }[] = [
  { id: 'console', label: 'Log' },
  { id: 'wire', label: 'BT Wire' },
  { id: 'cli', label: 'CLI' },
  { id: 'hex', label: 'Hex' },
];

export const LOG_FILTERS: readonly LogFilter[] = ['all', 'warn', 'error'];

export const TOP_PANEL_MIN_HEIGHT_PX = 130;
export const TOP_PANEL_MIN_MAX_HEIGHT_PX = 240;
export const TOP_PANEL_MAX_HEIGHT_RATIO = 0.68;

export const LEVEL_BADGE: Record<StudioLogEntry['level'], string> = {
  info: 'text-[#8e96a6]',
  warn: 'text-amber-400',
  error: 'text-red-400',
  packet: 'text-[#e85d2a]',
};

export const SOURCE_COLOR: Record<StudioLogEntry['source'], string> = {
  preview: 'text-sky-400',
  print: 'text-[#e85d2a]',
  printer: 'text-emerald-400',
  assets: 'text-violet-400',
  scene: 'text-cyan-400',
  cli: 'text-amber-300',
  engine: 'text-[#c5cbd6]',
};

export function formatLogTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
