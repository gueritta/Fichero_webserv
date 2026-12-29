import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BookmarkPlus, Check } from 'lucide-react';
import type { WireViewMode } from '../../../constants/machineConfig';
import { getTranslationToneClass } from '../../../constants/machineConfig';
import {
  FAMILY_LABEL,
  PROTOCOL_COMMANDS,
  formatAsciiPreview,
  formatHex,
  type ProtocolCommand,
  type TranslationResult,
} from '../../../utils/printerProtocol';
import { formatLogTime } from '../formatters';
import type { LocalWireEntry } from './types';

export interface BleWireEntryCardProps {
  entry: LocalWireEntry;
  translation: TranslationResult | undefined;
  viewMode: WireViewMode;
  connected: boolean;
  deltaMs?: number | null;
  variant?: 'standalone' | 'tx-header' | 'reply';
  onEditHex: (hex: string) => void;
  onResendBytes: (bytes: number[]) => void;
  onCopyHex: (hex: string) => void;
  onLoadCommand: (cmd: ProtocolCommand) => void;
  onSaveCustomFrame: (name: string, bytes: number[]) => void;
}

const ByteDiffLine: React.FC<{
  actual: readonly number[];
  example?: readonly number[];
}> = ({ actual, example }) => {
  if (!example || example.length === 0) return null;
  const maxLen = Math.max(actual.length, example.length);
  return (
    <div className="flex flex-wrap items-center gap-1 mt-0.5 font-mono text-[10px]">
      <span className="text-[#6d7584] mr-0.5">Diff:</span>
      {Array.from({ length: maxLen }, (_, idx) => {
        const a = idx < actual.length ? actual[idx] & 0xff : null;
        const e = idx < example.length ? example[idx] & 0xff : null;
        const same = a !== null && e !== null && a === e;
        const hexText =
          e !== null ? e.toString(16).toUpperCase().padStart(2, '0') : '—';
        return (
          <span
            key={idx}
            title={
              same
                ? `Byte ${idx}: matches ${hexText}`
                : `Byte ${idx}: expected ${hexText}, got ${
                    a !== null ? a.toString(16).toUpperCase().padStart(2, '0') : 'none'
                  }`
            }
            className={`px-1 rounded border ${
              same
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            {hexText}
          </span>
        );
      })}
    </div>
  );
};

export const BleWireEntryCard: React.FC<BleWireEntryCardProps> = ({
  entry,
  translation,
  viewMode,
  connected,
  deltaMs,
  variant = 'standalone',
  onEditHex,
  onResendBytes,
  onCopyHex,
  onLoadCommand,
  onSaveCustomFrame,
}) => {
  const [savingName, setSavingName] = useState(false);
  const [customName, setCustomName] = useState('');

  const hexStr = formatHex(entry.bytes);
  const asciiStr = formatAsciiPreview(entry.bytes);
  const isTx = entry.direction === 'tx';
  const channelLabel = entry.synthetic ? 'DEC' : entry.channel.toUpperCase();

  const submitSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customName.trim();
    if (!cleaned) return;
    onSaveCustomFrame(cleaned, entry.bytes);
    setSavingName(false);
    setCustomName('');
  };

  const wrapperClass =
    variant === 'reply'
      ? 'mt-2 pt-2 border-t border-[#222630] pl-2.5 space-y-1'
      : variant === 'tx-header'
      ? 'space-y-1'
      : 'rounded-lg bg-[#14161b] border border-[#23262e] px-2.5 py-2 space-y-1';

  return (
    <div className={wrapperClass}>
      {/* Row header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono tabular-nums text-[#6d7584]">
            {formatLogTime(entry.ts)}
          </span>
          <span className="text-[#3e434f]" aria-hidden="true">
            ·
          </span>
          <span
            className={`inline-flex items-center gap-0.5 font-medium ${
              isTx ? 'text-[#e85d2a]' : 'text-emerald-400'
            }`}
          >
            {isTx ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownLeft className="w-3 h-3" />
            )}
            {isTx ? 'Sent' : 'Reply'}
          </span>
          <span className="text-[#3e434f]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[#8e96a6]">{channelLabel}</span>
          <span className="text-[#3e434f]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-[#6d7584]">
            {entry.bytes.length} B
          </span>
          {deltaMs !== null && deltaMs !== undefined && (
            <>
              <span className="text-[#3e434f]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-emerald-400/90">
                +{deltaMs} ms
              </span>
            </>
          )}
          {entry.note && (
            <>
              <span className="text-[#3e434f]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#8e96a6] truncate">{entry.note}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEditHex(hexStr)}
            className="px-1.5 py-0.5 rounded text-[10px] text-[#98a0ae] hover:text-white hover:bg-[#23262e] whitespace-nowrap"
          >
            Edit
          </button>
          {isTx && connected && (
            <button
              type="button"
              onClick={() => onResendBytes(entry.bytes)}
              className="px-1.5 py-0.5 rounded text-[10px] text-[#ffb090] hover:text-white hover:bg-[#e85d2a]/20 whitespace-nowrap"
            >
              Resend
            </button>
          )}
          {translation && !translation.known && (
            <button
              type="button"
              onClick={() => {
                setSavingName((v) => !v);
                setCustomName('');
              }}
              title="Save this frame as a reusable custom command"
              className="px-1.5 py-0.5 rounded text-[10px] text-sky-300 hover:text-white hover:bg-sky-500/20 inline-flex items-center gap-0.5 whitespace-nowrap"
            >
              <BookmarkPlus className="w-3 h-3" />
              Save
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopyHex(hexStr)}
            className="px-1.5 py-0.5 rounded text-[10px] text-[#98a0ae] hover:text-white hover:bg-[#23262e] whitespace-nowrap"
          >
            Copy
          </button>
        </div>
      </div>

      {/* Inline save custom command prompt */}
      {savingName && (
        <form onSubmit={submitSave} className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Name this frame (e.g. Custom Backfeed)…"
            autoFocus
            className="flex-1 min-w-0 min-h-[26px] px-2 rounded bg-[#0e0f12] border border-[#2f3543] focus:border-sky-400 outline-none text-[11px] text-[#eceef2] placeholder:text-[#666f7e]"
          />
          <button
            type="submit"
            className="px-2 py-1 rounded bg-sky-500/25 hover:bg-sky-500/40 text-sky-200 text-[10.5px] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Check className="w-3 h-3" />
            Save
          </button>
        </form>
      )}

      {/* Hex + ASCII */}
      {viewMode !== 'decoded' && (
        <div className="font-mono text-[11.5px] leading-snug break-all text-[#eceef2]">
          {hexStr}
          {asciiStr && (
            <span className="ml-2 text-[#7f8796] text-[10.5px]">"{asciiStr}"</span>
          )}
        </div>
      )}

      {/* Translation + byte-by-byte diff */}
      {viewMode !== 'hex' && translation && (
        <div className="text-[11.5px] leading-snug space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`font-medium ${getTranslationToneClass(translation.tone)}`}>
              {translation.headline}
            </span>
            {translation.family && (
              <span className="text-[10.5px] text-[#7f8796]">
                · {FAMILY_LABEL[translation.family]}
              </span>
            )}
            {translation.matchSource === 'fallback' && translation.family && (
              <span className="text-[10px] text-amber-300/90">
                · Matched in other subset
              </span>
            )}
          </div>
          {translation.detail && (
            <div className="text-[10.5px] text-[#8e96a6]">{translation.detail}</div>
          )}

          {!translation.known && translation.closest.length > 0 && (
            <div className="mt-1.5 pt-1.5 border-t border-[#23262e] space-y-1.5">
              <div className="text-[10px] text-[#7f8796]">
                Closest matches across device subsets:
              </div>
              {translation.closest.map((match, idx) => (
                <div
                  key={`${match.title}-${idx}`}
                  className="flex flex-wrap items-start justify-between gap-2 text-[10.5px] text-[#c5cbd6]"
                >
                  <div className="min-w-0 flex-1">
                    <div>
                      <span className="font-medium text-[#eceef2]">{match.title}</span>
                      <span className="text-[#7f8796]">
                        {' '}
                        · {FAMILY_LABEL[match.family]} · {match.score}% match
                      </span>
                      <span className="font-mono text-[#e85d2a] ml-1.5">
                        {match.patternHex}
                      </span>
                      <span className="text-[#7f8796]"> · {match.reason}</span>
                    </div>
                    <ByteDiffLine actual={entry.bytes} example={match.exampleBytes} />
                  </div>
                  {match.commandId && (
                    <button
                      type="button"
                      onClick={() => {
                        const cmd = PROTOCOL_COMMANDS.find((c) => c.id === match.commandId);
                        if (cmd) onLoadCommand(cmd);
                      }}
                      className="px-2 py-0.5 rounded bg-[#23262e] hover:bg-[#e85d2a] text-[10px] text-white whitespace-nowrap shrink-0 transition-colors"
                    >
                      Load
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
