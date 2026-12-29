import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TERM_DEFAULT_COMMAND_ID,
  TERM_SEND_WAIT_REPLY_MS,
  TERM_WIRE_BUFFER_UI_MAX,
  type QuickProbeConfig,
  type StreamFilter,
  type WireViewMode,
} from '../../constants/machineConfig';
import { printerClient } from '../../utils/printerClient';
import {
  PROTOCOL_COMMANDS,
  assembleCommandBytes,
  describeAssembledBytes,
  formatHex,
  getDefaultParamValues,
  parseComposerInput,
  searchProtocolCommands,
  translatePrinterFrame,
  type ProtocolCommand,
  type ProtocolFamily,
  type ReadSubsetSelection,
  type SubsetSelection,
} from '../../utils/printerProtocol';
import { formatLogTime } from './formatters';
import { BleCommandConstructor } from './terminal/BleCommandConstructor';
import { BleComposerBar } from './terminal/BleComposerBar';
import { BleQuickProbesBar } from './terminal/BleQuickProbesBar';
import { BleSubsetSelectorBar } from './terminal/BleSubsetSelectorBar';
import { BleTerminalToolbar } from './terminal/BleTerminalToolbar';
import { BleWireEntryCard } from './terminal/BleWireEntryCard';
import {
  buildWireConversations,
  customToProtocolCommand,
  detectProfileFromDeviceName,
  loadCustomCommands,
  loadHistory,
  loadRecentCommandIds,
  loadSubsetPrefs,
  matchCustomCommandTranslation,
  pushRecentCommandId,
  saveCustomCommands,
  saveHistory,
  saveSubsetPrefs,
  type CustomSavedCommand,
  type LocalWireEntry,
} from './terminal/types';

export interface BleTerminalPaneProps {
  onToast?: (msg: string) => void;
}

export const BleTerminalPane: React.FC<BleTerminalPaneProps> = ({ onToast }) => {
  const [entries, setEntries] = useState<LocalWireEntry[]>(() => printerClient.getWireLog());
  const [connected, setConnected] = useState<boolean>(() => printerClient.isWebBleConnected());
  const [deviceName, setDeviceName] = useState<string | null>(() =>
    printerClient.getWebBleDeviceName()
  );

  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [viewMode, setViewMode] = useState<WireViewMode>('both');
  const [pairedMode, setPairedMode] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [probesCollapsed, setProbesCollapsed] = useState(false);
  const [envelope, setEnvelope] = useState(false);

  // Composer state
  const [inputMode, setInputMode] = useState<'hex' | 'ascii'>('hex');
  const [rawInput, setRawInput] = useState('');
  const [inputErr, setInputErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>(loadHistory);
  const [histIdx, setHistIdx] = useState(-1);
  const [draftBeforeHist, setDraftBeforeHist] = useState('');

  // Read & Write subset selections (persisted)
  const [writeSubset, setWriteSubset] = useState<SubsetSelection>(() => loadSubsetPrefs().write);
  const [readSubset, setReadSubset] = useState<ReadSubsetSelection>(() => loadSubsetPrefs().read);
  const [subsetsLinked, setSubsetsLinked] = useState<boolean>(() => loadSubsetPrefs().linked);

  // Command constructor & custom/recent commands state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCmdId, setSelectedCmdId] = useState<string>(TERM_DEFAULT_COMMAND_ID);
  const [recentCmdIds, setRecentCmdIds] = useState<string[]>(loadRecentCommandIds);
  const [customCommands, setCustomCommands] = useState<CustomSavedCommand[]>(loadCustomCommands);
  const [paramValues, setParamValues] = useState<Record<string, number | string>>(() =>
    getDefaultParamValues(
      PROTOCOL_COMMANDS.find((c) => c.id === TERM_DEFAULT_COMMAND_ID) ?? PROTOCOL_COMMANDS[0]
    )
  );
  const [patchedBytes, setPatchedBytes] = useState<number[] | null>(null);
  const [editingByteIdx, setEditingByteIdx] = useState<number | null>(null);
  const [editingByteText, setEditingByteText] = useState('');

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const synthSeqRef = useRef(100000);

  const detectedProfile = useMemo(
    () => detectProfileFromDeviceName(deviceName),
    [deviceName]
  );

  const allAvailableCommands = useMemo(
    () => [...customCommands.map(customToProtocolCommand), ...PROTOCOL_COMMANDS],
    [customCommands]
  );

  const selectedCmd: ProtocolCommand = useMemo(
    () => allAvailableCommands.find((c) => c.id === selectedCmdId) ?? PROTOCOL_COMMANDS[0],
    [allAvailableCommands, selectedCmdId]
  );

  const recentCommands = useMemo(
    () =>
      recentCmdIds
        .map((id) => allAvailableCommands.find((c) => c.id === id))
        .filter((c): c is ProtocolCommand => Boolean(c)),
    [allAvailableCommands, recentCmdIds]
  );

  const filteredCommands = useMemo(
    () => searchProtocolCommands(searchQuery, writeSubset),
    [searchQuery, writeSubset]
  );

  const assembledBytes = useMemo(
    () => patchedBytes ?? assembleCommandBytes(selectedCmd, paramValues),
    [patchedBytes, selectedCmd, paramValues]
  );

  const annotatedBytes = useMemo(
    () => describeAssembledBytes(selectedCmd, paramValues, patchedBytes),
    [selectedCmd, paramValues, patchedBytes]
  );

  // Live subscription to BLE TX/RX packets & connection state
  useEffect(() => {
    const syncConn = () => {
      setConnected(printerClient.isWebBleConnected());
      setDeviceName(printerClient.getWebBleDeviceName());
    };
    syncConn();
    const unsubState = printerClient.onWebBleStateChange(syncConn);
    const unsubWire = printerClient.onWirePacket((pkt) => {
      setEntries((prev) => {
        const next = [...prev, pkt];
        return next.length > TERM_WIRE_BUFFER_UI_MAX
          ? next.slice(next.length - TERM_WIRE_BUFFER_UI_MAX)
          : next;
      });
    });
    return () => {
      unsubState();
      unsubWire();
    };
  }, []);

  // Auto-scroll wire feed
  useEffect(() => {
    if (!autoScroll) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries.length, autoScroll]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (streamFilter === 'tx') return e.direction === 'tx';
      if (streamFilter === 'rx') return e.direction === 'rx' && e.channel !== 'ff03';
      if (streamFilter === 'ff03') return e.channel === 'ff03';
      return true;
    });
  }, [entries, streamFilter]);

  const conversationItems = useMemo(
    () => buildWireConversations(filteredEntries),
    [filteredEntries]
  );

  // Pre-compute translations (checking custom saved commands first, then Read subset + fallbacks)
  const translatedEntries = useMemo(() => {
    let lastTxBytes: number[] | null = null;
    const map = new Map<number, ReturnType<typeof translatePrinterFrame>>();
    for (const e of entries) {
      const customHit = matchCustomCommandTranslation(e.bytes, customCommands);
      if (e.direction === 'tx') {
        map.set(
          e.id,
          customHit ?? translatePrinterFrame(e.bytes, 'tx', { channel: e.channel, readSubset })
        );
        lastTxBytes = e.bytes;
      } else {
        map.set(
          e.id,
          customHit ??
            translatePrinterFrame(e.bytes, 'rx', {
              channel: e.channel,
              lastTxBytes,
              readSubset,
            })
        );
      }
    }
    return map;
  }, [entries, readSubset, customCommands]);

  const handleChangeWriteSubset = (next: SubsetSelection) => {
    setWriteSubset(next);
    const nextRead: ReadSubsetSelection = subsetsLinked
      ? next === 'all'
        ? 'auto'
        : next
      : readSubset;
    if (subsetsLinked) setReadSubset(nextRead);
    saveSubsetPrefs({ write: next, read: nextRead, linked: subsetsLinked });
    if (next !== 'all' && selectedCmd.family !== next) {
      const firstInSubset = PROTOCOL_COMMANDS.find((c) => c.family === next);
      if (firstInSubset) {
        setSelectedCmdId(firstInSubset.id);
        setParamValues(getDefaultParamValues(firstInSubset));
        setPatchedBytes(null);
      }
    }
  };

  const handleChangeReadSubset = (next: ReadSubsetSelection) => {
    setReadSubset(next);
    const nextWrite: SubsetSelection = subsetsLinked
      ? next === 'auto'
        ? 'all'
        : next
      : writeSubset;
    if (subsetsLinked) setWriteSubset(nextWrite);
    saveSubsetPrefs({ write: nextWrite, read: next, linked: subsetsLinked });
  };

  const handleToggleLink = () => {
    const nextLinked = !subsetsLinked;
    setSubsetsLinked(nextLinked);
    if (nextLinked) {
      const nextRead: ReadSubsetSelection = writeSubset === 'all' ? 'auto' : writeSubset;
      setReadSubset(nextRead);
      saveSubsetPrefs({ write: writeSubset, read: nextRead, linked: true });
    } else {
      saveSubsetPrefs({ write: writeSubset, read: readSubset, linked: false });
    }
  };

  const handleApplyDetectedProfile = (family: ProtocolFamily) => {
    setWriteSubset(family);
    setReadSubset(family);
    setSubsetsLinked(true);
    saveSubsetPrefs({ write: family, read: family, linked: true });
    onToast?.(`Profile switched to ${family}`);
  };

  const notify = (msg: string) => onToast?.(msg);

  const pushHistory = (entry: string) => {
    const trimmed = entry.trim();
    if (!trimmed) return;
    setHistory((prev) => {
      const next = [trimmed, ...prev.filter((x) => x !== trimmed)];
      saveHistory(next);
      return next;
    });
  };

  const loadCommand = (cmd: ProtocolCommand, openDrawer = true) => {
    setSelectedCmdId(cmd.id);
    setParamValues(getDefaultParamValues(cmd));
    setPatchedBytes(null);
    setEditingByteIdx(null);
    setPickerOpen(false);
    setRecentCmdIds((prev) => pushRecentCommandId(cmd.id, prev));
    if (typeof cmd.needsEnvelope === 'boolean') {
      setEnvelope(cmd.needsEnvelope);
    }
    if (openDrawer) setBuilderOpen(true);
  };

  const handleToggleBuilder = () => {
    if (!builderOpen) {
      setBuilderOpen(true);
      setPickerOpen(true);
      window.setTimeout(() => searchInputRef.current?.focus(), 30);
    } else {
      setBuilderOpen(false);
      setPickerOpen(false);
    }
  };

  const appendSynthetic = (direction: 'tx' | 'rx', bytes: number[], note: string) => {
    const pkt: LocalWireEntry = {
      id: synthSeqRef.current++,
      ts: Date.now(),
      direction,
      channel: 'bridge',
      bytes,
      note,
      synthetic: true,
    };
    setEntries((prev) => [...prev, pkt].slice(-TERM_WIRE_BUFFER_UI_MAX));
  };

  const sendBytes = async (
    bytes: number[],
    opts?: { envelope?: boolean; note?: string; historyLabel?: string }
  ) => {
    if (bytes.length === 0) return;
    setInputErr(null);
    setBusy(true);
    const useEnv = opts?.envelope ?? envelope;
    if (opts?.historyLabel) pushHistory(opts.historyLabel);
    try {
      const res = await printerClient.sendRawBytes(new Uint8Array(bytes), {
        envelope: useEnv,
        note: opts?.note,
        waitReplyMs: TERM_SEND_WAIT_REPLY_MS,
      });
      if (!res.ok) {
        setInputErr(res.error);
        notify(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendInput = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsed = parseComposerInput(rawInput, inputMode);
    if (!parsed.ok) {
      setInputErr(parsed.error);
      return;
    }
    await sendBytes(parsed.bytes, {
      envelope,
      note: envelope ? 'Manual command (enveloped)' : 'Manual command',
      historyLabel: rawInput.trim(),
    });
    setHistIdx(-1);
    setDraftBeforeHist('');
  };

  const handleDecodeInput = (direction: 'rx' | 'tx' = 'rx') => {
    const parsed = parseComposerInput(rawInput, inputMode);
    if (!parsed.ok) {
      setInputErr(parsed.error);
      return;
    }
    setInputErr(null);
    appendSynthetic(
      direction,
      parsed.bytes,
      direction === 'rx' ? 'Offline decoded reply' : 'Offline decoded command'
    );
    pushHistory(rawInput.trim());
  };

  const handleTriggerProbe = async (probe: QuickProbeConfig) => {
    if (probe.kind === 'test-stripe-1648x16') {
      const wBytes = 206; // 1648 dots / 8 = 0x00CE
      const rows = 16;
      const bitmap = new Uint8Array(wBytes * rows);
      for (let r = 0; r < rows; r++) {
        const rowOff = r * wBytes;
        if (r < 3 || r >= rows - 3) {
          bitmap.fill(0xff, rowOff, rowOff + wBytes);
        } else {
          bitmap[rowOff] = 0xc0; // leftmost 2 edge dots solid
          bitmap[rowOff + wBytes - 1] = 0x03; // rightmost 2 edge dots solid
          for (let c = 1; c < wBytes - 1; c++) {
            bitmap[rowOff + c] = r % 2 === 0 ? 0xaa : 0x55;
          }
        }
      }
      const header = [0x1d, 0x76, 0x30, 0x00, wBytes & 0xff, (wBytes >> 8) & 0xff, rows & 0xff, (rows >> 8) & 0xff];
      if (connected) {
        let bin = '';
        for (let i = 0; i < bitmap.length; i++) bin += String.fromCharCode(bitmap[i]);
        const b64 = btoa(bin);
        setBusy(true);
        try {
          const res = await printerClient.sendPages([[b64, wBytes, rows]], 1);
          if (!res.ok) {
            setInputErr(res.error || '1648×16 stripe failed');
            notify(res.error || '1648×16 stripe failed');
          } else {
            notify('Sent 1648×16 borderless test stripe (206 B/row)');
          }
        } finally {
          setBusy(false);
        }
      } else {
        setRawInput(probe.hex);
        setInputMode('hex');
        setEnvelope(false);
        appendSynthetic('tx', header, `${probe.label} (206 B/row preview)`);
      }
      return;
    }

    const parsed = parseComposerInput(probe.hex, 'hex');
    if (!parsed.ok) return;
    if (connected) {
      await sendBytes(parsed.bytes, {
        envelope: Boolean(probe.envelope),
        note: probe.label,
        historyLabel: probe.hex,
      });
    } else {
      setRawInput(probe.hex);
      setInputMode('hex');
      if (typeof probe.envelope === 'boolean') setEnvelope(probe.envelope);
      appendSynthetic('tx', parsed.bytes, `${probe.label} (preview)`);
    }
  };

  const handleSaveCustomFrame = (name: string, bytes: number[]) => {
    const family: ProtocolFamily =
      writeSubset !== 'all'
        ? writeSubset
        : detectedProfile ?? 'fichero';
    const nextItem: CustomSavedCommand = {
      id: `custom-${Date.now()}`,
      name,
      family,
      bytes: Array.from(bytes, (b) => b & 0xff),
      envelope,
      createdAt: Date.now(),
    };
    const nextList = [nextItem, ...customCommands];
    setCustomCommands(nextList);
    saveCustomCommands(nextList);
    notify(`Saved "${name}"`);
  };

  const handleDeleteCustomCommand = (id: string) => {
    const nextList = customCommands.filter((c) => c.id !== id);
    setCustomCommands(nextList);
    saveCustomCommands(nextList);
    if (selectedCmdId === id) {
      setSelectedCmdId(TERM_DEFAULT_COMMAND_ID);
    }
    notify('Removed saved frame');
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      if (histIdx === -1) {
        setDraftBeforeHist(rawInput);
        setHistIdx(0);
        setRawInput(history[0]);
      } else if (histIdx < history.length - 1) {
        const next = histIdx + 1;
        setHistIdx(next);
        setRawInput(history[next]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === -1) return;
      if (histIdx === 0) {
        setHistIdx(-1);
        setRawInput(draftBeforeHist);
      } else {
        const next = histIdx - 1;
        setHistIdx(next);
        setRawInput(history[next]);
      }
    }
  };

  const handleCopyAll = async () => {
    const text = filteredEntries
      .map((e) => {
        const tr = translatedEntries.get(e.id);
        const dir = e.direction.toUpperCase();
        const ch = e.synthetic ? 'DEC' : e.channel.toUpperCase();
        return `[${formatLogTime(e.ts)}] ${dir} ${ch}  ${formatHex(e.bytes)}${
          tr ? `  # ${tr.headline}` : ''
        }`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || '(empty wire log)');
      notify('Copied terminal messages');
    } catch {
      notify('Clipboard unavailable');
    }
  };

  const handleCopyHex = async (hexStr: string) => {
    try {
      await navigator.clipboard.writeText(hexStr);
      notify('Copied hex');
    } catch {
      notify('Clipboard unavailable');
    }
  };

  const handleClear = () => {
    printerClient.clearWireLog();
    setEntries([]);
    setInputErr(null);
  };

  const commitByteEdit = () => {
    if (editingByteIdx === null) return;
    const cleaned = editingByteText.trim().replace(/^0x/i, '');
    if (/^[0-9a-fA-F]{1,2}$/.test(cleaned)) {
      const val = parseInt(cleaned, 16);
      const next = [...assembledBytes];
      next[editingByteIdx] = val;
      setPatchedBytes(next);
    }
    setEditingByteIdx(null);
  };

  // Smart omnibox live preview + /command or plain-word intent lookup
  const previewInputParsed = useMemo(
    () => (rawInput.trim() ? parseComposerInput(rawInput, inputMode) : null),
    [rawInput, inputMode]
  );

  const previewTranslation = useMemo(() => {
    if (!previewInputParsed || !previewInputParsed.ok) return null;
    return (
      matchCustomCommandTranslation(previewInputParsed.bytes, customCommands) ??
      translatePrinterFrame(previewInputParsed.bytes, 'tx', {
        readSubset: writeSubset === 'all' ? 'auto' : writeSubset,
      })
    );
  }, [previewInputParsed, writeSubset, customCommands]);

  const intentMatches = useMemo(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('/')) {
      return searchProtocolCommands(trimmed.slice(1), writeSubset).slice(0, 3);
    }
    if (inputMode === 'hex' && previewInputParsed && !previewInputParsed.ok && /[g-zG-Z]{2,}/.test(trimmed)) {
      return searchProtocolCommands(trimmed, writeSubset).slice(0, 3);
    }
    return [];
  }, [rawInput, inputMode, previewInputParsed, writeSubset]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0e0f12] text-[#d5d9e2]">
      <BleTerminalToolbar
        connected={connected}
        deviceName={deviceName}
        entryCount={filteredEntries.length}
        pairedMode={pairedMode}
        streamFilter={streamFilter}
        viewMode={viewMode}
        autoScroll={autoScroll}
        writeSubset={writeSubset}
        subsetsLinked={subsetsLinked}
        detectedProfile={detectedProfile}
        onTogglePairedMode={() => setPairedMode((v) => !v)}
        onChangeStreamFilter={setStreamFilter}
        onChangeViewMode={setViewMode}
        onToggleAutoScroll={() => setAutoScroll((v) => !v)}
        onChangeWriteSubset={handleChangeWriteSubset}
        onToggleLink={handleToggleLink}
        onApplyDetectedProfile={handleApplyDetectedProfile}
        onCopyAll={handleCopyAll}
        onClear={handleClear}
      />

      {!subsetsLinked && (
        <BleSubsetSelectorBar
          writeSubset={writeSubset}
          readSubset={readSubset}
          subsetsLinked={subsetsLinked}
          detectedProfile={detectedProfile}
          onChangeWriteSubset={handleChangeWriteSubset}
          onChangeReadSubset={handleChangeReadSubset}
          onToggleLink={handleToggleLink}
          onApplyDetectedProfile={handleApplyDetectedProfile}
        />
      )}

      <BleQuickProbesBar
        connected={connected}
        collapsed={probesCollapsed}
        onToggleCollapse={() => setProbesCollapsed((v) => !v)}
        onTriggerProbe={handleTriggerProbe}
      />

      {/* Live / decoded Sent & Reply stream */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-3 py-2 space-y-1.5 select-text"
      >
        {filteredEntries.length === 0 ? (
          <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-4xl">
            <div className="rounded-lg bg-[#14161b] border border-[#23262e] p-3 space-y-2">
              <div className="text-[12px] font-medium text-[#eceef2]">1. Decode sample replies</div>
              <p className="text-[11px] text-[#8e96a6] leading-relaxed">
                Click any frame to see how Packet Lab translates printer hex into plain English.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'AA (ACK)', bytes: [0xaa], note: 'Sample job ACK' },
                  { label: 'FB 04 (Lid)', bytes: [0xfb, 0x04], note: 'Sample cover alert' },
                  { label: 'FF 10 (Error)', bytes: [0xff, 0x10], note: 'Sample discard error' },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => appendSynthetic('rx', sample.bytes, sample.note)}
                    className="px-2 py-1 rounded bg-[#1b1e26] hover:bg-[#252a36] border border-[#2b303d] font-mono text-[10.5px] text-emerald-300 transition-colors"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-[#14161b] border border-[#23262e] p-3 space-y-2">
              <div className="text-[12px] font-medium text-[#eceef2]">2. Build a command</div>
              <p className="text-[11px] text-[#8e96a6] leading-relaxed">
                Adjust feed distance, print density, or status queries visually with live mm conversion.
              </p>
              <button
                type="button"
                onClick={handleToggleBuilder}
                className="px-2.5 py-1.5 rounded-md bg-[#e85d2a]/15 hover:bg-[#e85d2a]/25 border border-[#e85d2a]/40 text-[11px] font-medium text-[#ffb090] transition-colors"
              >
                Open Command Builder
              </button>
            </div>

            <div className="rounded-lg bg-[#14161b] border border-[#23262e] p-3 space-y-2">
              <div className="text-[12px] font-medium text-[#eceef2]">3. Paste or probe</div>
              <p className="text-[11px] text-[#8e96a6] leading-relaxed">
                Tap a probe chip above ({connected ? 'sends live over BLE' : 'previews offline'}), or paste hex below and tap <strong className="text-[#eceef2]">Decode Reply</strong>.
              </p>
            </div>
          </div>
        ) : pairedMode ? (
          conversationItems.map((item) => {
            if (!item.tx) {
              const single = item.replies[0].entry;
              return (
                <BleWireEntryCard
                  key={item.id}
                  entry={single}
                  translation={translatedEntries.get(single.id)}
                  viewMode={viewMode}
                  connected={connected}
                  onEditHex={(hex) => {
                    setRawInput(hex);
                    setInputMode('hex');
                    inputRef.current?.focus();
                  }}
                  onResendBytes={(bytes) =>
                    sendBytes(bytes, { envelope: false, note: 'Re-sent from log' })
                  }
                  onCopyHex={handleCopyHex}
                  onLoadCommand={(cmd) => loadCommand(cmd, true)}
                  onSaveCustomFrame={handleSaveCustomFrame}
                />
              );
            }

            return (
              <div
                key={item.id}
                className="rounded-lg bg-[#14161b] border border-[#23262e] px-2.5 py-2 space-y-1"
              >
                <BleWireEntryCard
                  entry={item.tx}
                  translation={translatedEntries.get(item.tx.id)}
                  viewMode={viewMode}
                  connected={connected}
                  variant="tx-header"
                  onEditHex={(hex) => {
                    setRawInput(hex);
                    setInputMode('hex');
                    inputRef.current?.focus();
                  }}
                  onResendBytes={(bytes) =>
                    sendBytes(bytes, { envelope: false, note: 'Re-sent from log' })
                  }
                  onCopyHex={handleCopyHex}
                  onLoadCommand={(cmd) => loadCommand(cmd, true)}
                  onSaveCustomFrame={handleSaveCustomFrame}
                />
                {item.replies.map(({ entry: reply, deltaMs }) => (
                  <BleWireEntryCard
                    key={reply.id}
                    entry={reply}
                    translation={translatedEntries.get(reply.id)}
                    viewMode={viewMode}
                    connected={connected}
                    deltaMs={deltaMs}
                    variant="reply"
                    onEditHex={(hex) => {
                      setRawInput(hex);
                      setInputMode('hex');
                      inputRef.current?.focus();
                    }}
                    onResendBytes={(bytes) =>
                      sendBytes(bytes, { envelope: false, note: 'Re-sent from log' })
                    }
                    onCopyHex={handleCopyHex}
                    onLoadCommand={(cmd) => loadCommand(cmd, true)}
                    onSaveCustomFrame={handleSaveCustomFrame}
                  />
                ))}
              </div>
            );
          })
        ) : (
          filteredEntries.map((entry) => (
            <BleWireEntryCard
              key={entry.id}
              entry={entry}
              translation={translatedEntries.get(entry.id)}
              viewMode={viewMode}
              connected={connected}
              onEditHex={(hex) => {
                setRawInput(hex);
                setInputMode('hex');
                inputRef.current?.focus();
              }}
              onResendBytes={(bytes) =>
                sendBytes(bytes, { envelope: false, note: 'Re-sent from log' })
              }
              onCopyHex={handleCopyHex}
              onLoadCommand={(cmd) => loadCommand(cmd, true)}
              onSaveCustomFrame={handleSaveCustomFrame}
            />
          ))
        )}
      </div>

      {builderOpen && (
        <BleCommandConstructor
          selectedCmd={selectedCmd}
          pickerOpen={pickerOpen}
          searchQuery={searchQuery}
          writeSubset={writeSubset}
          filteredCommands={filteredCommands}
          recentCommands={recentCommands}
          customCommands={customCommands}
          paramValues={paramValues}
          assembledBytes={assembledBytes}
          annotatedBytes={annotatedBytes}
          patchedBytes={patchedBytes}
          editingByteIdx={editingByteIdx}
          editingByteText={editingByteText}
          envelope={envelope}
          busy={busy}
          searchInputRef={searchInputRef}
          onClose={() => setBuilderOpen(false)}
          onTogglePicker={() => setPickerOpen((v) => !v)}
          onSearchQueryChange={setSearchQuery}
          onChangeWriteSubset={handleChangeWriteSubset}
          onSelectCommand={(cmd) => loadCommand(cmd, true)}
          onDeleteCustomCommand={handleDeleteCustomCommand}
          onUpdateParam={(paramId, value) => {
            setPatchedBytes(null);
            setParamValues((prev) => ({ ...prev, [paramId]: value }));
          }}
          onStartEditByte={(idx, val) => {
            setEditingByteIdx(idx);
            setEditingByteText(val.toString(16).toUpperCase().padStart(2, '0'));
          }}
          onChangeEditingByteText={setEditingByteText}
          onCommitByteEdit={commitByteEdit}
          onCancelByteEdit={() => setEditingByteIdx(null)}
          onResetBytes={() => {
            setPatchedBytes(null);
            setEditingByteIdx(null);
          }}
          onToggleEnvelope={setEnvelope}
          onCopyToInput={(hex) => {
            setRawInput(hex);
            setInputMode('hex');
            inputRef.current?.focus();
          }}
          onDecodePreview={() =>
            appendSynthetic('rx', assembledBytes, 'Decoded from constructor')
          }
          onSend={() =>
            sendBytes(assembledBytes, {
              envelope,
              note: selectedCmd.name,
              historyLabel: formatHex(assembledBytes),
            })
          }
        />
      )}

      <BleComposerBar
        builderOpen={builderOpen}
        inputMode={inputMode}
        rawInput={rawInput}
        envelope={envelope}
        inputErr={inputErr}
        previewTranslation={previewTranslation}
        intentMatches={intentMatches}
        busy={busy}
        inputRef={inputRef}
        onToggleBuilder={handleToggleBuilder}
        onToggleInputMode={() => setInputMode((m) => (m === 'hex' ? 'ascii' : 'hex'))}
        onToggleEnvelope={() => setEnvelope((v) => !v)}
        onChangeRawInput={(val) => {
          setRawInput(val);
          if (inputErr) setInputErr(null);
        }}
        onInputKeyDown={handleInputKeyDown}
        onDecodeInput={handleDecodeInput}
        onSendInput={handleSendInput}
        onSelectIntentCommand={(cmd) => {
          loadCommand(cmd, true);
          setRawInput('');
          setInputErr(null);
        }}
      />
    </div>
  );
};
