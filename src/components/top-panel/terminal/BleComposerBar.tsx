import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { getTranslationToneClass } from '../../../constants/machineConfig';
import type { ProtocolCommand, TranslationResult } from '../../../utils/printerProtocol';

export interface BleComposerBarProps {
  builderOpen: boolean;
  inputMode: 'hex' | 'ascii';
  rawInput: string;
  envelope: boolean;
  inputErr: string | null;
  previewTranslation: TranslationResult | null;
  intentMatches: ProtocolCommand[];
  busy: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onToggleBuilder: () => void;
  onToggleInputMode: () => void;
  onToggleEnvelope: () => void;
  onChangeRawInput: (val: string) => void;
  onInputKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onDecodeInput: (direction: 'rx' | 'tx') => void;
  onSendInput: (e?: React.FormEvent) => void;
  onSelectIntentCommand: (cmd: ProtocolCommand) => void;
}

export const BleComposerBar: React.FC<BleComposerBarProps> = ({
  builderOpen,
  inputMode,
  rawInput,
  envelope,
  inputErr,
  previewTranslation,
  intentMatches,
  busy,
  inputRef,
  onToggleBuilder,
  onToggleInputMode,
  onToggleEnvelope,
  onChangeRawInput,
  onInputKeyDown,
  onDecodeInput,
  onSendInput,
  onSelectIntentCommand,
}) => (
  <div className="shrink-0 border-t border-[#23262e] bg-[#141519] px-2.5 sm:px-3 py-2 space-y-1.5">
    {(inputErr || previewTranslation || intentMatches.length > 0) && (
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
        {previewTranslation ? (
          <span className={`${getTranslationToneClass(previewTranslation.tone)} truncate`}>
            Preview: {previewTranslation.headline}
          </span>
        ) : intentMatches.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            <span className="text-[#7f8796]">Quick load:</span>
            {intentMatches.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => onSelectIntentCommand(cmd)}
                className="px-2 py-0.5 rounded bg-[#1d2028] hover:bg-[#e85d2a]/20 border border-[#2d3240] hover:border-[#e85d2a]/50 text-[#eceef2] text-[10px] whitespace-nowrap transition-colors"
              >
                {cmd.name} <span className="font-mono text-[#e85d2a] ml-1">{cmd.patternHex}</span>
              </button>
            ))}
          </div>
        ) : inputErr ? (
          <span className="text-red-300">{inputErr}</span>
        ) : null}
      </div>
    )}

    <form onSubmit={onSendInput} className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onToggleBuilder}
        title="Open searchable command constructor"
        className={`min-h-[36px] px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
          builderOpen
            ? 'border-[#e85d2a]/60 bg-[#e85d2a]/15 text-[#ffb090]'
            : 'border-[#2a2e39] bg-[#1b1d24] text-[#d5d9e2] hover:bg-[#242731]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Build</span>
      </button>

      <button
        type="button"
        onClick={onToggleInputMode}
        title="Switch between Hex bytes and ASCII text"
        className="min-h-[36px] px-2 rounded-md bg-[#0e0f12] border border-[#2a2e39] font-mono text-[10.5px] text-[#c5cbd6] hover:text-white shrink-0"
      >
        {inputMode === 'hex' ? 'HEX' : 'TXT'}
      </button>

      <button
        type="button"
        onClick={onToggleEnvelope}
        title={
          envelope
            ? 'Fichero session envelope ON (00×12 → Enable → payload → Stop)'
            : 'Wrap outgoing command in Fichero session envelope'
        }
        className={`min-h-[36px] px-2 rounded-md border text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
          envelope
            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
            : 'border-[#2a2e39] bg-[#0e0f12] text-[#7f8796] hover:text-white'
        }`}
      >
        Wrap
      </button>

      <input
        ref={inputRef}
        type="text"
        value={rawInput}
        onChange={(e) => onChangeRawInput(e.target.value)}
        onKeyDown={onInputKeyDown}
        placeholder={
          inputMode === 'hex'
            ? 'Paste hex (e.g. FB 04), type /command, or enter bytes…'
            : 'Type text (supports \\r \\n \\x1b)…'
        }
        spellCheck={false}
        autoComplete="off"
        className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-md bg-[#0e0f12] border border-[#2a2e39] focus:border-[#e85d2a] outline-none font-mono text-[12px] text-[#eceef2] placeholder:text-[#565d6a]"
      />

      <div className="flex items-center rounded-md bg-[#23262e] border border-[#2e323d] overflow-hidden shrink-0">
        <button
          type="button"
          onClick={() => onDecodeInput('rx')}
          title="Translate pasted bytes as an incoming printer reply"
          className="min-h-[34px] px-2 hover:bg-[#2f3440] text-[10.5px] font-medium text-emerald-300 whitespace-nowrap transition-colors"
        >
          <span className="hidden sm:inline">Decode </span>Reply
        </button>
        <div className="w-px h-4 bg-[#343947]" />
        <button
          type="button"
          onClick={() => onDecodeInput('tx')}
          title="Translate pasted bytes as an outgoing printer command"
          className="min-h-[34px] px-2 hover:bg-[#2f3440] text-[10.5px] font-medium text-[#ffb090] whitespace-nowrap transition-colors"
        >
          Cmd
        </button>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="min-h-[36px] px-3 rounded-md bg-[#e85d2a] hover:bg-[#f06b39] disabled:opacity-50 text-[11px] font-medium text-white whitespace-nowrap shrink-0 transition-colors"
      >
        Send
      </button>
    </form>
  </div>
);
