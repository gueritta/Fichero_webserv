import React, { useRef, useState } from 'react';
import { Copy, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  WIRE_STREAM_FILTERS,
  WIRE_VIEW_MODES,
  type StreamFilter,
  type WireViewMode,
} from '../../../constants/machineConfig';
import {
  FAMILY_LABEL,
  PROTOCOL_COMMANDS,
  PROTOCOL_SUBSETS,
  type ProtocolFamily,
  type SubsetSelection,
} from '../../../utils/printerProtocol';
import { AnchoredPopover } from '../../shell/AnchoredPopover';

export interface BleTerminalToolbarProps {
  connected: boolean;
  deviceName: string | null;
  entryCount: number;
  pairedMode: boolean;
  streamFilter: StreamFilter;
  viewMode: WireViewMode;
  autoScroll: boolean;
  writeSubset: SubsetSelection;
  subsetsLinked: boolean;
  detectedProfile: ProtocolFamily | null;
  onTogglePairedMode: () => void;
  onChangeStreamFilter: (filter: StreamFilter) => void;
  onChangeViewMode: (mode: WireViewMode) => void;
  onToggleAutoScroll: () => void;
  onChangeWriteSubset: (next: SubsetSelection) => void;
  onToggleLink: () => void;
  onApplyDetectedProfile: (family: ProtocolFamily) => void;
  onCopyAll: () => void;
  onClear: () => void;
}

export const BleTerminalToolbar: React.FC<BleTerminalToolbarProps> = ({
  connected,
  deviceName,
  entryCount,
  pairedMode,
  streamFilter,
  viewMode,
  autoScroll,
  writeSubset,
  subsetsLinked,
  detectedProfile,
  onTogglePairedMode,
  onChangeStreamFilter,
  onChangeViewMode,
  onToggleAutoScroll,
  onChangeWriteSubset,
  onToggleLink,
  onApplyDetectedProfile,
  onCopyAll,
  onClear,
}) => {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement | null>(null);

  const showDetectedHint =
    detectedProfile !== null && subsetsLinked && writeSubset !== detectedProfile;
  const hasActiveFilter =
    streamFilter !== 'all' || viewMode !== 'both' || !subsetsLinked || !autoScroll;

  return (
    <div className="shrink-0 px-2.5 sm:px-3 py-1.5 border-b border-[#23262e] bg-[#141519] flex flex-wrap items-center justify-between gap-2 text-[11px] relative z-10">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span
          className={
            connected
              ? 'text-emerald-400 font-medium whitespace-nowrap'
              : 'text-[#98a0ae] whitespace-nowrap'
          }
        >
          {connected ? `Live · ${deviceName || 'BLE Printer'}` : 'Offline Decoder'}
        </span>
        <span className="text-[#3e434f]" aria-hidden="true">
          ·
        </span>
        <span className="font-mono tabular-nums text-[#7f8796] whitespace-nowrap">
          {entryCount} {entryCount === 1 ? 'packet' : 'packets'}
        </span>

        {subsetsLinked && (
          <label className="inline-flex items-center gap-1.5 min-w-0">
            <span className="text-[#3e434f]" aria-hidden="true">
              ·
            </span>
            <select
              aria-label="Printer protocol profile"
              value={writeSubset}
              onChange={(e) => onChangeWriteSubset(e.target.value as SubsetSelection)}
              className="min-h-[26px] max-w-[170px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-[#e85d2a]"
            >
              <option value="all">Auto protocol ({PROTOCOL_COMMANDS.length})</option>
              {PROTOCOL_SUBSETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel}
                </option>
              ))}
            </select>
          </label>
        )}

        {showDetectedHint && detectedProfile && (
          <button
            type="button"
            onClick={() => onApplyDetectedProfile(detectedProfile)}
            className="px-2 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20 text-[10px] whitespace-nowrap transition-colors"
            title="Detected from connected BLE device name"
          >
            Use {FAMILY_LABEL[detectedProfile]}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Conversations vs Raw toggle */}
        <button
          type="button"
          onClick={onTogglePairedMode}
          title={
            pairedMode
              ? 'Grouping Sent commands with Printer Replies (click for raw timeline)'
              : 'Showing raw chronological frames (click to pair Sent → Reply)'
          }
          className={`px-2 py-1 rounded border text-[10.5px] whitespace-nowrap transition-colors ${
            pairedMode
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-[#262932] text-[#98a0ae] hover:text-white'
          }`}
        >
          {pairedMode ? 'Paired Q&A' : 'Raw Feed'}
        </button>

        {/* Display & Stream Filters Popover */}
        <div ref={optionsRef} className="relative">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((v) => !v)}
            className={`px-2 py-1 rounded border text-[10.5px] inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
              optionsOpen || hasActiveFilter
                ? 'border-[#e85d2a]/50 bg-[#e85d2a]/12 text-[#ffb090]'
                : 'border-[#262932] text-[#98a0ae] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>View</span>
          </button>

          <AnchoredPopover
            open={optionsOpen}
            onClose={() => setOptionsOpen(false)}
            containerRef={optionsRef}
            align="right"
            side="bottom"
            role="dialog"
            ariaLabel="Packet Lab view options"
            className="w-[248px] max-w-[calc(100vw-16px)] p-2.5 space-y-2.5"
          >
            <div className="space-y-1">
              <div className="text-[10.5px] text-[#8e96a6]">Packet direction</div>
              <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#0e0f12] border border-[#23262e] text-[10.5px]">
                {WIRE_STREAM_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeStreamFilter(f.id)}
                    className={`py-1 rounded whitespace-nowrap transition-colors ${
                      streamFilter === f.id
                        ? 'bg-[#262932] text-white'
                        : 'text-[#7f8796] hover:text-[#e4e7ee]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10.5px] text-[#8e96a6]">Show fields</div>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0e0f12] border border-[#23262e] text-[10.5px]">
                {WIRE_VIEW_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeViewMode(m.id)}
                    className={`py-1 rounded whitespace-nowrap transition-colors ${
                      viewMode === m.id
                        ? 'bg-[#262932] text-white'
                        : 'text-[#7f8796] hover:text-[#e4e7ee]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-[#262a35] space-y-1">
              <label className="flex items-center justify-between gap-2 text-[11px] text-[#d5d9e2] cursor-pointer py-0.5">
                <span>Auto-scroll new packets</span>
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={onToggleAutoScroll}
                  className="accent-[#e85d2a]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-[11px] text-[#d5d9e2] cursor-pointer py-0.5">
                <span>Split Write / Read protocols</span>
                <input
                  type="checkbox"
                  checked={!subsetsLinked}
                  onChange={onToggleLink}
                  className="accent-[#e85d2a]"
                />
              </label>
            </div>
          </AnchoredPopover>
        </div>

        <button
          type="button"
          onClick={onCopyAll}
          title="Copy packet log"
          aria-label="Copy packet log"
          className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onClear}
          title="Clear packets"
          aria-label="Clear packets"
          className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
