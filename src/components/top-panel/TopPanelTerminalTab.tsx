import React from 'react';
import type { PacketTelemetry, StudioLogEntry } from '../../utils/studioLog';
import { BleTerminalPane } from './BleTerminalPane';
import { ConsoleLogView } from './terminal/ConsoleLogView';
import { HexTelemetryView } from './terminal/HexTelemetryView';
import type { TerminalSubTab } from './topPanelConfig';

export interface TopPanelTerminalTabProps {
  termTab: TerminalSubTab;
  telemetry: PacketTelemetry | null;
  filteredLogs: StudioLogEntry[];
  cmdInput: string;
  cliHistory?: string[];
  listRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onCmdInputChange: (val: string) => void;
  onCmdKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onRunCommand?: (cmd: string) => void;
  onToast?: (msg: string) => void;
}

export const TopPanelTerminalTab: React.FC<TopPanelTerminalTabProps> = ({
  termTab,
  telemetry,
  filteredLogs,
  cmdInput,
  cliHistory,
  listRef,
  inputRef,
  onCmdInputChange,
  onCmdKeyDown,
  onSubmitCommand,
  onRunCommand,
  onToast,
}) => {
  if (termTab === 'wire') {
    return <BleTerminalPane onToast={onToast} />;
  }

  if (termTab === 'hex') {
    return <HexTelemetryView telemetry={telemetry} />;
  }

  return (
    <ConsoleLogView
      mode={termTab === 'cli' ? 'cli' : 'console'}
      filteredLogs={filteredLogs}
      cmdInput={cmdInput}
      cliHistory={cliHistory}
      listRef={listRef}
      inputRef={inputRef}
      onCmdInputChange={onCmdInputChange}
      onCmdKeyDown={onCmdKeyDown}
      onSubmitCommand={onSubmitCommand}
      onRunCommand={onRunCommand}
    />
  );
};
