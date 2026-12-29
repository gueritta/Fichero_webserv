import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  formatHex,
  wrapWithEnvelope,
  type AnnotatedByte,
} from '../../../utils/printerProtocol';

export interface BleBytePatchStripProps {
  assembledBytes: number[];
  annotatedBytes: AnnotatedByte[];
  patchedBytes: number[] | null;
  editingByteIdx: number | null;
  editingByteText: string;
  envelope: boolean;
  onStartEditByte: (idx: number, currentVal: number) => void;
  onChangeEditingByteText: (text: string) => void;
  onCommitByteEdit: () => void;
  onCancelByteEdit: () => void;
  onResetBytes: () => void;
}

export const BleBytePatchStrip: React.FC<BleBytePatchStripProps> = ({
  assembledBytes,
  annotatedBytes,
  patchedBytes,
  editingByteIdx,
  editingByteText,
  envelope,
  onStartEditByte,
  onChangeEditingByteText,
  onCommitByteEdit,
  onCancelByteEdit,
  onResetBytes,
}) => (
  <div className="space-y-1.5">
    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
      <div className="flex flex-wrap items-center gap-2 text-[#8e96a6]">
        <span>
          Assembled bytes ({assembledBytes.length} B) — tap any byte to edit
          {patchedBytes && <span className="text-amber-300"> · patched</span>}
        </span>
        <span className="inline-flex items-center gap-2 text-[9.5px] text-[#6e7685]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-[#2c3242] border border-[#3e465c]" />
            Opcode
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-[#e85d2a]/30 border border-[#e85d2a]/60" />
            Param
          </span>
        </span>
      </div>

      {patchedBytes && (
        <button
          type="button"
          onClick={onResetBytes}
          className="text-[#98a0ae] hover:text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          Reset bytes
        </button>
      )}
    </div>

    <div className="flex flex-wrap gap-1">
      {assembledBytes.map((b, i) => {
        const meta = annotatedBytes[i];
        const isParam = meta?.role === 'param';
        const roleLabel = meta?.label ?? (i === 0 ? 'CMD' : 'OP');

        if (editingByteIdx === i) {
          return (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <input
                type="text"
                value={editingByteText}
                onChange={(e) => onChangeEditingByteText(e.target.value)}
                onBlur={onCommitByteEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onCommitByteEdit();
                  if (e.key === 'Escape') onCancelByteEdit();
                }}
                maxLength={4}
                autoFocus
                className="w-9 h-7 text-center rounded bg-[#0e0f12] border border-[#e85d2a] font-mono text-[11px] text-white outline-none"
              />
              <span className="text-[8.5px] font-mono text-[#7f8796]">{roleLabel}</span>
            </div>
          );
        }

        return (
          <div key={i} className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => onStartEditByte(i, b)}
              title={`Byte ${i} (${isParam ? `Parameter: ${roleLabel}` : 'Fixed opcode'})`}
              className={`min-w-[30px] h-7 px-1.5 rounded border font-mono tabular-nums text-[11px] transition-colors ${
                isParam
                  ? 'bg-[#e85d2a]/12 border-[#e85d2a]/45 text-[#ffb090] hover:border-[#e85d2a]'
                  : 'bg-[#0e0f12] border-[#2a2e39] text-[#eceef2] hover:border-[#e85d2a]'
              }`}
            >
              {b.toString(16).toUpperCase().padStart(2, '0')}
            </button>
            <span
              className={`text-[8.5px] font-mono leading-none ${
                isParam ? 'text-[#e85d2a]/90' : 'text-[#5d6574]'
              }`}
            >
              {roleLabel}
            </span>
          </div>
        );
      })}
    </div>

    {envelope && (
      <div className="font-mono text-[10px] text-[#7f8796] break-all">
        With envelope ({wrapWithEnvelope(assembledBytes).length} B):{' '}
        <span className="text-emerald-300/80">00×12 · 10 FF FE 01</span> ·{' '}
        <span className="text-[#e85d2a]">{formatHex(assembledBytes)}</span> ·{' '}
        <span className="text-emerald-300/80">10 FF FE 45</span>
      </div>
    )}
  </div>
);
