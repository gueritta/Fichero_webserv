import React from 'react';
import { Send, X } from 'lucide-react';
import {
  formatHex,
  type AnnotatedByte,
  type ProtocolCommand,
  type SubsetSelection,
} from '../../../utils/printerProtocol';
import { BleBytePatchStrip } from './BleBytePatchStrip';
import { BleCommandParamEditor } from './BleCommandParamEditor';
import { BleCommandPicker } from './BleCommandPicker';
import type { CustomSavedCommand } from './types';

export interface BleCommandConstructorProps {
  selectedCmd: ProtocolCommand;
  pickerOpen: boolean;
  searchQuery: string;
  writeSubset: SubsetSelection;
  filteredCommands: ProtocolCommand[];
  recentCommands: ProtocolCommand[];
  customCommands: CustomSavedCommand[];
  paramValues: Record<string, number | string>;
  assembledBytes: number[];
  annotatedBytes: AnnotatedByte[];
  patchedBytes: number[] | null;
  editingByteIdx: number | null;
  editingByteText: string;
  envelope: boolean;
  busy: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onTogglePicker: () => void;
  onSearchQueryChange: (q: string) => void;
  onChangeWriteSubset: (next: SubsetSelection) => void;
  onSelectCommand: (cmd: ProtocolCommand) => void;
  onDeleteCustomCommand: (id: string) => void;
  onUpdateParam: (paramId: string, value: number | string) => void;
  onStartEditByte: (idx: number, currentVal: number) => void;
  onChangeEditingByteText: (text: string) => void;
  onCommitByteEdit: () => void;
  onCancelByteEdit: () => void;
  onResetBytes: () => void;
  onToggleEnvelope: (checked: boolean) => void;
  onCopyToInput: (hex: string) => void;
  onDecodePreview: () => void;
  onSend: () => void;
}

export const BleCommandConstructor: React.FC<BleCommandConstructorProps> = ({
  selectedCmd,
  pickerOpen,
  searchQuery,
  writeSubset,
  filteredCommands,
  recentCommands,
  customCommands,
  paramValues,
  assembledBytes,
  annotatedBytes,
  patchedBytes,
  editingByteIdx,
  editingByteText,
  envelope,
  busy,
  searchInputRef,
  onClose,
  onTogglePicker,
  onSearchQueryChange,
  onChangeWriteSubset,
  onSelectCommand,
  onDeleteCustomCommand,
  onUpdateParam,
  onStartEditByte,
  onChangeEditingByteText,
  onCommitByteEdit,
  onCancelByteEdit,
  onResetBytes,
  onToggleEnvelope,
  onCopyToInput,
  onDecodePreview,
  onSend,
}) => (
  <div className="shrink-0 max-h-[48vh] overflow-y-auto border-t border-[#2b2f3a] bg-[#141519] px-2.5 sm:px-3 py-2.5 space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <div className="text-[12px] font-medium text-[#eceef2]">Command constructor</div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Hide constructor"
        className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#23262e]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>

    <BleCommandPicker
      selectedCmd={selectedCmd}
      pickerOpen={pickerOpen}
      searchQuery={searchQuery}
      writeSubset={writeSubset}
      filteredCommands={filteredCommands}
      recentCommands={recentCommands}
      customCommands={customCommands}
      searchInputRef={searchInputRef}
      onTogglePicker={onTogglePicker}
      onSearchQueryChange={onSearchQueryChange}
      onChangeWriteSubset={onChangeWriteSubset}
      onSelectCommand={onSelectCommand}
      onDeleteCustomCommand={onDeleteCustomCommand}
    />

    <div className="text-[11px] text-[#98a0ae] leading-snug">
      {selectedCmd.description}
      {selectedCmd.expectedReply && (
        <span className="text-[#7f8796]"> · Expected reply: {selectedCmd.expectedReply}</span>
      )}
    </div>

    <BleCommandParamEditor
      params={selectedCmd.params}
      paramValues={paramValues}
      onUpdateParam={onUpdateParam}
    />

    <BleBytePatchStrip
      assembledBytes={assembledBytes}
      annotatedBytes={annotatedBytes}
      patchedBytes={patchedBytes}
      editingByteIdx={editingByteIdx}
      editingByteText={editingByteText}
      envelope={envelope}
      onStartEditByte={onStartEditByte}
      onChangeEditingByteText={onChangeEditingByteText}
      onCommitByteEdit={onCommitByteEdit}
      onCancelByteEdit={onCancelByteEdit}
      onResetBytes={onResetBytes}
    />

    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <label className="inline-flex items-center gap-2 text-[11px] text-[#c5cbd6] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={envelope}
          onChange={(e) => onToggleEnvelope(e.target.checked)}
          className="accent-[#e85d2a]"
        />
        Wrap in Fichero envelope (00×12 → Enable → Stop)
      </label>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onCopyToInput(formatHex(assembledBytes))}
          className="px-2.5 py-1.5 rounded-md bg-[#23262e] hover:bg-[#2f333e] text-[11px] text-[#eceef2] whitespace-nowrap transition-colors"
        >
          Copy to input
        </button>
        <button
          type="button"
          onClick={onDecodePreview}
          className="px-2.5 py-1.5 rounded-md bg-[#23262e] hover:bg-[#2f333e] text-[11px] text-[#eceef2] whitespace-nowrap transition-colors"
        >
          Decode
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSend}
          className="px-3 py-1.5 rounded-md bg-[#e85d2a] hover:bg-[#f06b39] disabled:opacity-50 text-[11px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <Send className="w-3 h-3" />
          {busy ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  </div>
);
