import React from 'react';
import { SplitSquareHorizontal } from 'lucide-react';
import {
  FAMILY_LABEL,
  PROTOCOL_COMMANDS,
  PROTOCOL_SUBSETS,
  type ProtocolFamily,
  type ReadSubsetSelection,
  type SubsetSelection,
} from '../../../utils/printerProtocol';

export interface BleSubsetSelectorBarProps {
  writeSubset: SubsetSelection;
  readSubset: ReadSubsetSelection;
  subsetsLinked: boolean;
  detectedProfile: ProtocolFamily | null;
  onChangeWriteSubset: (next: SubsetSelection) => void;
  onChangeReadSubset: (next: ReadSubsetSelection) => void;
  onToggleLink: () => void;
  onApplyDetectedProfile: (family: ProtocolFamily) => void;
}

export const BleSubsetSelectorBar: React.FC<BleSubsetSelectorBarProps> = ({
  writeSubset,
  readSubset,
  subsetsLinked,
  detectedProfile,
  onChangeWriteSubset,
  onChangeReadSubset,
  onToggleLink,
  onApplyDetectedProfile,
}) => {
  const showDetectedHint =
    detectedProfile !== null &&
    (subsetsLinked
      ? writeSubset !== detectedProfile
      : writeSubset !== detectedProfile || readSubset !== detectedProfile);

  return (
    <div className="shrink-0 px-2.5 sm:px-3 py-1.5 border-b border-[#23262e] bg-[#111216] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[10.5px]">
      {subsetsLinked ? (
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <label className="inline-flex items-center gap-1.5 min-w-0">
            <span className="text-[#c5cbd6] font-medium whitespace-nowrap">Protocol profile</span>
            <select
              value={writeSubset}
              onChange={(e) => onChangeWriteSubset(e.target.value as SubsetSelection)}
              className="min-h-[26px] max-w-[210px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-[#e85d2a]"
            >
              <option value="all">Auto · All protocols ({PROTOCOL_COMMANDS.length})</option>
              {PROTOCOL_SUBSETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel} ({s.framing})
                </option>
              ))}
            </select>
          </label>

          {showDetectedHint && detectedProfile && (
            <button
              type="button"
              onClick={() => onApplyDetectedProfile(detectedProfile)}
              className="px-2 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20 text-[10px] whitespace-nowrap transition-colors"
              title="Detected from connected BLE device name"
            >
              Match {FAMILY_LABEL[detectedProfile]}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <label className="inline-flex items-center gap-1.5 min-w-0">
            <span className="text-[#e85d2a] font-medium whitespace-nowrap">Write</span>
            <select
              value={writeSubset}
              onChange={(e) => onChangeWriteSubset(e.target.value as SubsetSelection)}
              className="min-h-[26px] max-w-[180px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-[#e85d2a]"
            >
              <option value="all">All ({PROTOCOL_COMMANDS.length})</option>
              {PROTOCOL_SUBSETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel} ({s.framing})
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 min-w-0">
            <span className="text-emerald-400 font-medium whitespace-nowrap">Read</span>
            <select
              value={readSubset}
              onChange={(e) => onChangeReadSubset(e.target.value as ReadSubsetSelection)}
              className="min-h-[26px] max-w-[180px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-emerald-500/70"
            >
              <option value="auto">Auto (all subsets)</option>
              {PROTOCOL_SUBSETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel} ({s.framing})
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleLink}
        title={
          subsetsLinked
            ? 'Single unified profile (click to split Write and Read decoders independently)'
            : 'Split Write/Read active (click to unify into one profile)'
        }
        className={`px-2 py-0.5 rounded border text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
          subsetsLinked
            ? 'border-[#2c313d] text-[#98a0ae] hover:text-white'
            : 'border-[#e85d2a]/50 bg-[#e85d2a]/15 text-[#ffb090]'
        }`}
      >
        <SplitSquareHorizontal className="w-3 h-3" />
        <span>{subsetsLinked ? 'Split R/W' : 'Split R/W active'}</span>
      </button>
    </div>
  );
};
