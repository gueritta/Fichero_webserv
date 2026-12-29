import React from 'react';
import { ChevronDown, Search, Trash2, X } from 'lucide-react';
import { getCommandStatusToneClass } from '../../../constants/machineConfig';
import {
  FAMILY_LABEL,
  PROTOCOL_COMMANDS,
  PROTOCOL_SUBSETS,
  STATUS_LABEL,
  type ProtocolCommand,
  type SubsetSelection,
} from '../../../utils/printerProtocol';
import { customToProtocolCommand, type CustomSavedCommand } from './types';

export interface BleCommandPickerProps {
  selectedCmd: ProtocolCommand;
  pickerOpen: boolean;
  searchQuery: string;
  writeSubset: SubsetSelection;
  filteredCommands: ProtocolCommand[];
  recentCommands: ProtocolCommand[];
  customCommands: CustomSavedCommand[];
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onTogglePicker: () => void;
  onSearchQueryChange: (q: string) => void;
  onChangeWriteSubset: (next: SubsetSelection) => void;
  onSelectCommand: (cmd: ProtocolCommand) => void;
  onDeleteCustomCommand: (id: string) => void;
}

export const BleCommandPicker: React.FC<BleCommandPickerProps> = ({
  selectedCmd,
  pickerOpen,
  searchQuery,
  writeSubset,
  filteredCommands,
  recentCommands,
  customCommands,
  searchInputRef,
  onTogglePicker,
  onSearchQueryChange,
  onChangeWriteSubset,
  onSelectCommand,
  onDeleteCustomCommand,
}) => {
  const customAsProtocol = customCommands
    .map(customToProtocolCommand)
    .filter((cmd) => {
      if (writeSubset !== 'all' && cmd.family !== writeSubset) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        cmd.name.toLowerCase().includes(q) ||
        cmd.patternHex.toLowerCase().includes(q)
      );
    });

  return (
    <div className="relative space-y-1.5">
      <button
        type="button"
        onClick={onTogglePicker}
        className="w-full min-h-[38px] px-3 rounded-lg bg-[#0e0f12] border border-[#2b2f3a] hover:border-[#3e4454] flex items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-[#eceef2] truncate">
            {selectedCmd.name}
          </div>
          <div className="text-[10.5px] text-[#8e96a6] truncate">
            {FAMILY_LABEL[selectedCmd.family]} ·{' '}
            <span className={getCommandStatusToneClass(selectedCmd.status)}>
              {STATUS_LABEL[selectedCmd.status]}
            </span>{' '}
            · <span className="font-mono text-[#e85d2a]">{selectedCmd.patternHex}</span>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#8e96a6] shrink-0 transition-transform ${
            pickerOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {pickerOpen && (
        <div className="rounded-lg bg-[#0e0f12] border border-[#2b2f3a] p-2 space-y-2">
          {/* Search-first input */}
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#16181f] border border-[#262a35]">
            <Search className="w-3.5 h-3.5 text-[#7f8796] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search command, hex (1B 4A, 10 FF), or tag (retract, gap, battery)…"
              className="flex-1 bg-transparent outline-none text-[11.5px] text-[#eceef2] placeholder:text-[#5d6574]"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Clear search"
                className="text-[#7f8796] hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Recent commands quick chips */}
          {recentCommands.length > 0 && !searchQuery.trim() && (
            <div className="space-y-1">
              <div className="text-[9.5px] uppercase tracking-wider text-[#6e7685] px-0.5">
                Recent
              </div>
              <div className="flex flex-wrap gap-1">
                {recentCommands.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => onSelectCommand(cmd)}
                    className={`px-2 py-0.5 rounded text-[10.5px] border transition-colors ${
                      cmd.id === selectedCmd.id
                        ? 'border-[#e85d2a]/50 bg-[#e85d2a]/15 text-[#ffb090]'
                        : 'border-[#252933] bg-[#16181f] text-[#c5cbd6] hover:text-white'
                    }`}
                  >
                    {cmd.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Write subset filter bar */}
          <div className="flex flex-wrap gap-1 text-[10.5px]">
            <button
              type="button"
              onClick={() => onChangeWriteSubset('all')}
              className={`px-2 py-0.5 rounded whitespace-nowrap ${
                writeSubset === 'all'
                  ? 'bg-[#e85d2a] text-white'
                  : 'bg-[#1a1d25] text-[#98a0ae] hover:text-white'
              }`}
            >
              All ({PROTOCOL_COMMANDS.length + customCommands.length})
            </button>
            {PROTOCOL_SUBSETS.map((fam) => (
              <button
                key={fam.id}
                type="button"
                onClick={() => onChangeWriteSubset(fam.id)}
                className={`px-2 py-0.5 rounded whitespace-nowrap ${
                  writeSubset === fam.id
                    ? 'bg-[#e85d2a] text-white'
                    : 'bg-[#1a1d25] text-[#98a0ae] hover:text-white'
                }`}
              >
                {fam.shortLabel}
              </button>
            ))}
          </div>

          {/* Results list */}
          <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
            {customAsProtocol.length > 0 && (
              <div className="space-y-1 pb-1">
                <div className="text-[9.5px] uppercase tracking-wider text-sky-400/90 px-1 pt-0.5">
                  Saved custom frames
                </div>
                {customAsProtocol.map((cmd) => (
                  <div
                    key={cmd.id}
                    className={`flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-md transition-colors ${
                      cmd.id === selectedCmd.id
                        ? 'bg-[#e85d2a]/15 border border-[#e85d2a]/40'
                        : 'hover:bg-[#1a1d25] border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCommand(cmd)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-[#eceef2] truncate">
                          {cmd.name}
                        </span>
                        <span className="font-mono text-[10px] text-sky-300 shrink-0">
                          {cmd.patternHex}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#7f8796] truncate">
                        {FAMILY_LABEL[cmd.family]} · Saved custom command
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomCommand(cmd.id)}
                      title="Delete saved command"
                      className="p-1 rounded text-[#7f8796] hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {filteredCommands.length === 0 && customAsProtocol.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-[#6e7685]">
                No commands match "{searchQuery}".
              </div>
            ) : (
              filteredCommands.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => onSelectCommand(cmd)}
                  className={`w-full text-left px-2.5 py-2 rounded-md transition-colors ${
                    cmd.id === selectedCmd.id
                      ? 'bg-[#e85d2a]/15 border border-[#e85d2a]/40'
                      : 'hover:bg-[#1a1d25] border border-transparent'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-[#eceef2] truncate">
                      {cmd.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#e85d2a] shrink-0">
                      {cmd.patternHex}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#8e96a6] truncate">
                    {FAMILY_LABEL[cmd.family]} ·{' '}
                    <span className={getCommandStatusToneClass(cmd.status)}>
                      {STATUS_LABEL[cmd.status]}
                    </span>{' '}
                    · {cmd.description}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
