import React from 'react';
import type { PacketTelemetry, StudioLogEntry } from '../../utils/studioLog';
import { BleTerminalPane } from './BleTerminalPane';
import {
  LEVEL_BADGE,
  SOURCE_COLOR,
  formatLogTime,
  type TerminalSubTab,
} from './topPanelConfig';

export interface TopPanelTerminalTabProps {
  termTab: TerminalSubTab;
  telemetry: PacketTelemetry | null;
  filteredLogs: StudioLogEntry[];
  cmdInput: string;
  listRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onCmdInputChange: (val: string) => void;
  onCmdKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onToast?: (msg: string) => void;
}

export const TopPanelTerminalTab: React.FC<TopPanelTerminalTabProps> = ({
  termTab,
  telemetry,
  filteredLogs,
  cmdInput,
  listRef,
  inputRef,
  onCmdInputChange,
  onCmdKeyDown,
  onSubmitCommand,
  onToast,
}) => {
  if (termTab === 'wire') {
    return <BleTerminalPane onToast={onToast} />;
  }

  if (termTab === 'hex') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto p-3 font-mono text-[11px] space-y-3 bg-[#0e0f12]">
        {!telemetry ? (
          <div className="text-[#6e7685] py-3">
            No raster telemetry yet. Edit the label or open Print to capture GS v 0 byte counts and packet headers.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
                <div className="text-[9px] uppercase text-[#7f8796]">Raster Size</div>
                <div className="text-[#eceef2] tabular-nums">{telemetry.wBytes}B × {telemetry.heightDots}px</div>
              </div>
              <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
                <div className="text-[9px] uppercase text-[#7f8796]">Total Bytes</div>
                <div className="text-[#eceef2] tabular-nums">{telemetry.totalBytes.toLocaleString()} B</div>
              </div>
              <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
                <div className="text-[9px] uppercase text-[#7f8796]">Render Time</div>
                <div className="text-[#eceef2] tabular-nums">{telemetry.durationMs} ms</div>
              </div>
              <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
                <div className="text-[9px] uppercase text-[#7f8796]">Ink Coverage</div>
                <div className="text-[#eceef2] tabular-nums">
                  {telemetry.inkCoveragePct !== undefined ? `${telemetry.inkCoveragePct}%` : '—'}
                </div>
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#14161b] border border-[#23262e] space-y-1">
              {telemetry.commands.map((c, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#98a0ae]">{c.name}</span>
                  <span className="text-[#e85d2a]">{c.hex}</span>
                </div>
              ))}
            </div>
            <div className="p-2.5 rounded bg-[#14161b] border border-[#23262e] text-[#c5cbd6] break-all">
              {telemetry.rasterHexHead || '—'}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0e0f12]">
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed space-y-0.5 select-text"
      >
        {filteredLogs.length === 0 ? (
          <div className="text-[#6e7685] py-2">
            {termTab === 'cli'
              ? 'Type "help" for studio commands (status, density, speed, preset, print, ls, set).'
              : 'No log entries matching current filter.'}
          </div>
        ) : (
          filteredLogs.map((entry) => (
            <div
              key={entry.id}
              className={`flex items-start gap-2 px-1 -mx-1 rounded ${
                entry.level === 'error' ? 'bg-red-500/10' : entry.level === 'warn' ? 'bg-amber-500/5' : ''
              }`}
            >
              <span className="text-[#5c6370] shrink-0 tabular-nums">{formatLogTime(entry.ts)}</span>
              <span className={`shrink-0 uppercase text-[10px] w-11 ${LEVEL_BADGE[entry.level]}`}>
                {entry.level === 'packet' ? 'pkt' : entry.level}
              </span>
              <span className={`shrink-0 w-14 ${SOURCE_COLOR[entry.source]}`}>[{entry.source}]</span>
              <span className="text-[#e4e7ee] break-words min-w-0">
                {entry.message}
                {entry.detail && <span className="text-[#8e96a6]"> · {entry.detail}</span>}
              </span>
            </div>
          ))
        )}
      </div>
      {termTab === 'cli' && (
        <form
          onSubmit={onSubmitCommand}
          className="shrink-0 px-3 py-1.5 border-t border-[#23262e] bg-[#141519] flex items-center gap-2 font-mono text-[12px]"
        >
          <span className="text-[#e85d2a] select-none shrink-0">fichero&gt;</span>
          <input
            ref={inputRef}
            type="text"
            value={cmdInput}
            onChange={(e) => onCmdInputChange(e.target.value)}
            onKeyDown={onCmdKeyDown}
            placeholder="help · status · density 7 · preset save Shipping · ls · set"
            spellCheck={false}
            autoComplete="off"
            className="flex-1 bg-transparent outline-none text-[#eceef2] placeholder:text-[#565d6a]"
          />
          <button
            type="submit"
            className="px-2 py-0.5 rounded bg-[#262932] hover:bg-[#e85d2a] text-[10px] text-white transition-colors shrink-0"
          >
            Run
          </button>
        </form>
      )}
    </div>
  );
};
