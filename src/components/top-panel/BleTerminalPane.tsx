import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Copy,
  Play,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { DOTS_PER_MM } from '../../types/studio';
import { printerClient, type WirePacket } from '../../utils/printerClient';
import {
  FAMILY_LABEL,
  PROTOCOL_COMMANDS,
  PROTOCOL_SUBSETS,
  STATUS_LABEL,
  assembleCommandBytes,
  formatAsciiPreview,
  formatHex,
  getDefaultParamValues,
  parseComposerInput,
  searchProtocolCommands,
  translatePrinterFrame,
  wrapWithEnvelope,
  type ProtocolCommand,
  type ReadSubsetSelection,
  type SubsetSelection,
} from '../../utils/printerProtocol';
import { formatLogTime } from './topPanelConfig';

type StreamFilter = 'all' | 'tx' | 'rx' | 'ff03';
type ViewMode = 'both' | 'decoded' | 'hex';

interface LocalWireEntry extends WirePacket {
  synthetic?: boolean;
}

const HISTORY_KEY = 'fichero_ble_term_history_v1';
const SUBSET_PREFS_KEY = 'fichero_ble_term_subsets_v1';

interface SubsetPrefs {
  write: SubsetSelection;
  read: ReadSubsetSelection;
  linked: boolean;
}

function loadSubsetPrefs(): SubsetPrefs {
  try {
    const raw = localStorage.getItem(SUBSET_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SubsetPrefs>;
      const validIds = new Set<string>(PROTOCOL_SUBSETS.map((s) => s.id));
      const write: SubsetSelection = p.write === 'all' || (p.write && validIds.has(p.write)) ? p.write : 'all';
      const read: ReadSubsetSelection = p.read === 'auto' || (p.read && validIds.has(p.read)) ? p.read : 'auto';
      return { write, read, linked: typeof p.linked === 'boolean' ? p.linked : true };
    }
  } catch {
    // ignore storage errors
  }
  return { write: 'all', read: 'auto', linked: true };
}

function saveSubsetPrefs(prefs: SubsetPrefs): void {
  try {
    localStorage.setItem(SUBSET_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

const QUICK_PROBES: ReadonlyArray<{ label: string; hex: string; envelope?: boolean }> = [
  { label: 'Model', hex: '10 FF 20 F0' },
  { label: 'Firmware', hex: '10 FF 20 F1' },
  { label: 'Battery', hex: '10 FF 50 F1' },
  { label: 'Wakeup', hex: '00 00 00 00 00 00 00 00 00 00 00 00' },
  { label: 'Feed 5 mm', hex: '1B 4A 28', envelope: true },
  { label: 'Retract 5 mm', hex: '1B 4B 28', envelope: true },
  { label: 'Stop', hex: '10 FF FE 45' },
];

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: string[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

export interface BleTerminalPaneProps {
  onToast?: (msg: string) => void;
}

export const BleTerminalPane: React.FC<BleTerminalPaneProps> = ({ onToast }) => {
  const [entries, setEntries] = useState<LocalWireEntry[]>(() => printerClient.getWireLog());
  const [connected, setConnected] = useState<boolean>(() => printerClient.isWebBleConnected());
  const [deviceName, setDeviceName] = useState<string | null>(() => printerClient.getWebBleDeviceName());

  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('both');
  const [autoScroll, setAutoScroll] = useState(true);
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

  // Command constructor state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCmdId, setSelectedCmdId] = useState<string>('escpos-feed-dots');
  const [paramValues, setParamValues] = useState<Record<string, number | string>>(() =>
    getDefaultParamValues(PROTOCOL_COMMANDS.find((c) => c.id === 'escpos-feed-dots') ?? PROTOCOL_COMMANDS[0])
  );
  const [patchedBytes, setPatchedBytes] = useState<number[] | null>(null);
  const [editingByteIdx, setEditingByteIdx] = useState<number | null>(null);
  const [editingByteText, setEditingByteText] = useState('');

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const synthSeqRef = useRef(100000);

  const selectedCmd: ProtocolCommand = useMemo(
    () => PROTOCOL_COMMANDS.find((c) => c.id === selectedCmdId) ?? PROTOCOL_COMMANDS[0],
    [selectedCmdId]
  );

  const filteredCommands = useMemo(
    () => searchProtocolCommands(searchQuery, writeSubset),
    [searchQuery, writeSubset]
  );

  const handleChangeWriteSubset = (next: SubsetSelection) => {
    setWriteSubset(next);
    const nextRead: ReadSubsetSelection = subsetsLinked ? (next === 'all' ? 'auto' : next) : readSubset;
    if (subsetsLinked) setReadSubset(nextRead);
    saveSubsetPrefs({ write: next, read: nextRead, linked: subsetsLinked });
    // Keep selected command aligned if current one isn't in the chosen Write subset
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
    const nextWrite: SubsetSelection = subsetsLinked ? (next === 'auto' ? 'all' : next) : writeSubset;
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

  const assembledBytes = useMemo(
    () => patchedBytes ?? assembleCommandBytes(selectedCmd, paramValues),
    [patchedBytes, selectedCmd, paramValues]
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
        return next.length > 350 ? next.slice(next.length - 350) : next;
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

  // Pre-compute translation using the active Read subset first, falling back to other subsets
  const translatedEntries = useMemo(() => {
    let lastTxBytes: number[] | null = null;
    const map = new Map<number, ReturnType<typeof translatePrinterFrame>>();
    for (const e of entries) {
      if (e.direction === 'tx') {
        map.set(e.id, translatePrinterFrame(e.bytes, 'tx', { channel: e.channel, readSubset }));
        lastTxBytes = e.bytes;
      } else {
        map.set(e.id, translatePrinterFrame(e.bytes, 'rx', { channel: e.channel, lastTxBytes, readSubset }));
      }
    }
    return map;
  }, [entries, readSubset]);

  const notify = (msg: string) => onToast?.(msg);

  const pushHistory = (entry: string) => {
    const trimmed = entry.trim();
    if (!trimmed) return;
    setHistory((prev) => {
      const next = [trimmed, ...prev.filter((x) => x !== trimmed)].slice(0, 40);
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
    if (typeof cmd.needsEnvelope === 'boolean') {
      setEnvelope(cmd.needsEnvelope);
    }
    if (openDrawer) setBuilderOpen(true);
  };

  const appendSynthetic = (
    direction: 'tx' | 'rx',
    bytes: number[],
    note: string
  ) => {
    const pkt: LocalWireEntry = {
      id: synthSeqRef.current++,
      ts: Date.now(),
      direction,
      channel: 'bridge',
      bytes,
      note,
      synthetic: true,
    };
    setEntries((prev) => [...prev, pkt].slice(-350));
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
        waitReplyMs: 900,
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
        return `[${formatLogTime(e.ts)}] ${dir} ${ch}  ${formatHex(e.bytes)}${tr ? `  # ${tr.headline}` : ''}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || '(empty wire log)');
      notify('Copied terminal messages');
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

  const previewInputParsed = useMemo(
    () => (rawInput.trim() ? parseComposerInput(rawInput, inputMode) : null),
    [rawInput, inputMode]
  );

  const previewTranslation = useMemo(() => {
    if (!previewInputParsed || !previewInputParsed.ok) return null;
    return translatePrinterFrame(previewInputParsed.bytes, 'tx', {
      readSubset: writeSubset === 'all' ? 'auto' : writeSubset,
    });
  }, [previewInputParsed, writeSubset]);

  const toneClass = (tone: string) => {
    if (tone === 'ok') return 'text-emerald-300';
    if (tone === 'warn') return 'text-amber-300';
    if (tone === 'error') return 'text-red-300';
    if (tone === 'info') return 'text-sky-300';
    return 'text-[#b6bcc8]';
  };

  const statusToneClass = (status: ProtocolCommand['status']) => {
    if (status === 'verified') return 'text-emerald-400';
    if (status === 'experimental') return 'text-amber-400';
    return 'text-sky-300';
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0e0f12] text-[#d5d9e2]">
      {/* Compact control bar */}
      <div className="shrink-0 px-2.5 sm:px-3 py-1.5 border-b border-[#23262e] bg-[#141519] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className={connected ? 'text-emerald-400 font-medium whitespace-nowrap' : 'text-[#8e96a6] whitespace-nowrap'}>
            {connected ? `Live · ${deviceName || 'BLE Printer'}` : 'Offline decode mode'}
          </span>
          <span className="text-[#3e434f]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#7f8796] whitespace-nowrap">
            {filteredEntries.length} msg
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Stream filter */}
          <div className="flex items-center p-0.5 rounded-md bg-[#0e0f12] border border-[#23262e] text-[10.5px]">
            {([
              ['all', 'All'],
              ['tx', 'TX'],
              ['rx', 'RX'],
              ['ff03', 'FF03'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStreamFilter(id)}
                className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
                  streamFilter === id ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-[#e4e7ee]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Display mode */}
          <div className="flex items-center p-0.5 rounded-md bg-[#0e0f12] border border-[#23262e] text-[10.5px]">
            {([
              ['both', 'Both'],
              ['decoded', 'Text'],
              ['hex', 'Hex'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
                  viewMode === id ? 'bg-[#262932] text-white' : 'text-[#7f8796] hover:text-[#e4e7ee]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`px-2 py-0.5 rounded border text-[10.5px] whitespace-nowrap transition-colors ${
              autoScroll
                ? 'border-[#e85d2a]/50 bg-[#e85d2a]/15 text-[#ffb090]'
                : 'border-[#262932] text-[#8e96a6] hover:text-white'
            }`}
          >
            Follow
          </button>

          <button
            type="button"
            onClick={handleCopyAll}
            title="Copy messages"
            aria-label="Copy messages"
            className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title="Clear messages"
            aria-label="Clear messages"
            className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#242731]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Write & Read device/protocol subset bar */}
      <div className="shrink-0 px-2.5 sm:px-3 py-1.5 border-b border-[#23262e] bg-[#111216] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px]">
        <label className="inline-flex items-center gap-1.5 min-w-0">
          <span className="text-[#e85d2a] font-medium whitespace-nowrap">Write subset</span>
          <select
            value={writeSubset}
            onChange={(e) => handleChangeWriteSubset(e.target.value as SubsetSelection)}
            className="min-h-[26px] max-w-[190px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-[#e85d2a]"
          >
            <option value="all">All subsets ({PROTOCOL_COMMANDS.length})</option>
            {PROTOCOL_SUBSETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortLabel} ({s.framing})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={handleToggleLink}
          title={subsetsLinked ? 'Subsets linked (tap to pick Write and Read separately)' : 'Subsets split (tap to link Write and Read)'}
          className={`px-2 py-0.5 rounded border text-[10px] whitespace-nowrap transition-colors ${
            subsetsLinked
              ? 'border-[#333846] text-[#98a0ae] hover:text-white'
              : 'border-[#e85d2a]/50 bg-[#e85d2a]/15 text-[#ffb090]'
          }`}
        >
          {subsetsLinked ? 'Linked' : 'Split'}
        </button>

        <label className="inline-flex items-center gap-1.5 min-w-0">
          <span className="text-emerald-400 font-medium whitespace-nowrap">Read subset</span>
          <select
            value={readSubset}
            onChange={(e) => handleChangeReadSubset(e.target.value as ReadSubsetSelection)}
            className="min-h-[26px] max-w-[190px] px-1.5 rounded bg-[#181a21] border border-[#2a2e39] text-[#eceef2] text-[10.5px] outline-none focus:border-emerald-500/70"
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

      {/* Live / decoded TX & RX stream */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-3 py-2 space-y-1.5 select-text"
      >
        {filteredEntries.length === 0 ? (
          <div className="py-4 space-y-3">
            <div className="text-[12px] text-[#8e96a6] max-w-xl leading-relaxed">
              Every outgoing command (<span className="text-[#e85d2a] font-mono">TX</span>) and incoming printer reply (
              <span className="text-emerald-400 font-mono">RX</span>) appears here translated into plain English.
              When disconnected, paste any hex frame below and tap <strong className="text-[#e4e7ee]">Decode RX</strong>.
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROBES.map((probe) => (
                <button
                  key={probe.label}
                  type="button"
                  onClick={() => {
                    if (connected) {
                      const parsed = parseComposerInput(probe.hex, 'hex');
                      if (parsed.ok) {
                        sendBytes(parsed.bytes, {
                          envelope: Boolean(probe.envelope),
                          note: probe.label,
                          historyLabel: probe.hex,
                        });
                      }
                    } else {
                      setRawInput(probe.hex);
                      setInputMode('hex');
                      if (typeof probe.envelope === 'boolean') setEnvelope(probe.envelope);
                      const parsed = parseComposerInput(probe.hex, 'hex');
                      if (parsed.ok) appendSynthetic('tx', parsed.bytes, `${probe.label} (preview)`);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-md bg-[#16181e] hover:bg-[#22252f] border border-[#252933] text-[11px] text-[#d5d9e2] flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Play className="w-3 h-3 text-[#e85d2a]" />
                  <span>{probe.label}</span>
                  <span className="font-mono text-[10px] text-[#7f8796]">{probe.hex.length > 14 ? `${probe.hex.slice(0, 11)}…` : probe.hex}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const tr = translatedEntries.get(entry.id);
            const hexStr = formatHex(entry.bytes);
            const asciiStr = formatAsciiPreview(entry.bytes);
            const isTx = entry.direction === 'tx';
            const channelLabel = entry.synthetic ? 'DEC' : entry.channel.toUpperCase();

            return (
              <div
                key={entry.id}
                className="rounded-lg bg-[#14161b] border border-[#23262e] px-2.5 py-2 space-y-1"
              >
                {/* Row header */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono tabular-nums text-[#6d7584]">{formatLogTime(entry.ts)}</span>
                    <span className="text-[#3e434f]" aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-0.5 font-mono font-medium ${isTx ? 'text-[#e85d2a]' : 'text-emerald-400'}`}>
                      {isTx ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownLeft className="w-3 h-3" />}
                      {isTx ? 'TX' : 'RX'}
                    </span>
                    <span className="text-[#3e434f]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#8e96a6]">{channelLabel}</span>
                    <span className="text-[#3e434f]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#6d7584]">{entry.bytes.length} B</span>
                    {entry.note && (
                      <>
                        <span className="text-[#3e434f]" aria-hidden="true">·</span>
                        <span className="text-[#8e96a6] truncate">{entry.note}</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput(hexStr);
                        setInputMode('hex');
                        inputRef.current?.focus();
                      }}
                      className="px-1.5 py-0.5 rounded text-[10px] text-[#98a0ae] hover:text-white hover:bg-[#23262e] whitespace-nowrap"
                    >
                      Edit
                    </button>
                    {isTx && connected && (
                      <button
                        type="button"
                        onClick={() => sendBytes(entry.bytes, { envelope: false, note: 'Re-sent from log' })}
                        className="px-1.5 py-0.5 rounded text-[10px] text-[#ffb090] hover:text-white hover:bg-[#e85d2a]/20 whitespace-nowrap"
                      >
                        Resend
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(hexStr);
                          notify('Copied hex');
                        } catch {
                          notify('Clipboard unavailable');
                        }
                      }}
                      className="px-1.5 py-0.5 rounded text-[10px] text-[#98a0ae] hover:text-white hover:bg-[#23262e] whitespace-nowrap"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                {/* Hex + ASCII */}
                {viewMode !== 'decoded' && (
                  <div className="font-mono text-[11.5px] leading-snug break-all text-[#eceef2]">
                    {hexStr}
                    {asciiStr && (
                      <span className="ml-2 text-[#7f8796] text-[10.5px]">"{asciiStr}"</span>
                    )}
                  </div>
                )}

                {/* Translation */}
                {viewMode !== 'hex' && tr && (
                  <div className="text-[11.5px] leading-snug space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className={`font-medium ${toneClass(tr.tone)}`}>{tr.headline}</span>
                      {tr.family && (
                        <span className="text-[10.5px] text-[#7f8796]">
                          · {FAMILY_LABEL[tr.family]}
                        </span>
                      )}
                      {tr.matchSource === 'fallback' && tr.family && (
                        <span className="text-[10px] text-amber-300/90">
                          · Matched in other subset
                        </span>
                      )}
                    </div>
                    {tr.detail && (
                      <div className="text-[10.5px] text-[#8e96a6]">{tr.detail}</div>
                    )}

                    {/* Closest matches across Fichero & other device subsets */}
                    {!tr.known && tr.closest.length > 0 && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#23262e] space-y-1">
                        <div className="text-[10px] text-[#7f8796]">
                          Closest matches across device subsets:
                        </div>
                        {tr.closest.map((match, idx) => (
                          <div
                            key={`${match.title}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#c5cbd6]"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-[#eceef2]">{match.title}</span>
                              <span className="text-[#7f8796]"> · {FAMILY_LABEL[match.family]}</span>
                              <span className="text-[#7f8796]"> · {match.score}% match</span>
                              <span className="font-mono text-[#e85d2a] ml-1.5">{match.patternHex}</span>
                              <span className="text-[#7f8796]"> · {match.reason}</span>
                            </div>
                            {match.commandId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const cmd = PROTOCOL_COMMANDS.find((c) => c.id === match.commandId);
                                  if (cmd) loadCommand(cmd, true);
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
          })
        )}
      </div>

      {/* Collapsible Command Constructor */}
      {builderOpen && (
        <div className="shrink-0 max-h-[48vh] overflow-y-auto border-t border-[#2b2f3a] bg-[#141519] px-2.5 sm:px-3 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] font-medium text-[#eceef2]">Command constructor</div>
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              aria-label="Hide constructor"
              className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#23262e]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Searchable command selector dropdown */}
          <div className="relative space-y-1.5">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="w-full min-h-[38px] px-3 rounded-lg bg-[#0e0f12] border border-[#2b2f3a] hover:border-[#3e4454] flex items-center justify-between gap-2 text-left"
            >
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[#eceef2] truncate">{selectedCmd.name}</div>
                <div className="text-[10.5px] text-[#8e96a6] truncate">
                  {FAMILY_LABEL[selectedCmd.family]} · <span className={statusToneClass(selectedCmd.status)}>{STATUS_LABEL[selectedCmd.status]}</span> · <span className="font-mono text-[#e85d2a]">{selectedCmd.patternHex}</span>
                </div>
              </div>
              <ChevronDown className={`w-4 h-4 text-[#8e96a6] shrink-0 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
            </button>

            {pickerOpen && (
              <div className="rounded-lg bg-[#0e0f12] border border-[#2b2f3a] p-2 space-y-2">
                {/* Search input */}
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#16181f] border border-[#262a35]">
                  <Search className="w-3.5 h-3.5 text-[#7f8796] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search command, hex (1B 4A, 10 FF), or tag (retract, gap, battery)…"
                    className="flex-1 bg-transparent outline-none text-[11.5px] text-[#eceef2] placeholder:text-[#5d6574]"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="text-[#7f8796] hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Write subset filter bar */}
                <div className="flex flex-wrap gap-1 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => handleChangeWriteSubset('all')}
                    className={`px-2 py-0.5 rounded whitespace-nowrap ${
                      writeSubset === 'all' ? 'bg-[#e85d2a] text-white' : 'bg-[#1a1d25] text-[#98a0ae] hover:text-white'
                    }`}
                  >
                    All ({PROTOCOL_COMMANDS.length})
                  </button>
                  {PROTOCOL_SUBSETS.map((fam) => (
                    <button
                      key={fam.id}
                      type="button"
                      onClick={() => handleChangeWriteSubset(fam.id)}
                      className={`px-2 py-0.5 rounded whitespace-nowrap ${
                        writeSubset === fam.id ? 'bg-[#e85d2a] text-white' : 'bg-[#1a1d25] text-[#98a0ae] hover:text-white'
                      }`}
                    >
                      {fam.shortLabel}
                    </button>
                  ))}
                </div>

                {/* Results list */}
                <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                  {filteredCommands.length === 0 ? (
                    <div className="py-3 text-center text-[11px] text-[#6e7685]">
                      No commands match "{searchQuery}".
                    </div>
                  ) : (
                    filteredCommands.map((cmd) => (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={() => loadCommand(cmd, true)}
                        className={`w-full text-left px-2.5 py-2 rounded-md transition-colors ${
                          cmd.id === selectedCmd.id
                            ? 'bg-[#e85d2a]/15 border border-[#e85d2a]/40'
                            : 'hover:bg-[#1a1d25] border border-transparent'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[11.5px] font-medium text-[#eceef2] truncate">{cmd.name}</span>
                          <span className="font-mono text-[10px] text-[#e85d2a] shrink-0">{cmd.patternHex}</span>
                        </div>
                        <div className="text-[10.5px] text-[#8e96a6] truncate">
                          {FAMILY_LABEL[cmd.family]} · <span className={statusToneClass(cmd.status)}>{STATUS_LABEL[cmd.status]}</span> · {cmd.description}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="text-[11px] text-[#98a0ae] leading-snug">
            {selectedCmd.description}
            {selectedCmd.expectedReply && (
              <span className="text-[#7f8796]"> · Expected reply: {selectedCmd.expectedReply}</span>
            )}
          </div>

          {/* Editable parameters */}
          {selectedCmd.params.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedCmd.params.map((spec) => {
                const value = paramValues[spec.id] ?? spec.defaultValue;
                const updateVal = (v: number | string) => {
                  setPatchedBytes(null);
                  setParamValues((prev) => ({ ...prev, [spec.id]: v }));
                };
                if (spec.type === 'enum' && spec.options) {
                  return (
                    <label key={spec.id} className="space-y-1 text-[11px]">
                      <span className="text-[#98a0ae] block">{spec.label}</span>
                      <select
                        value={Number(value)}
                        onChange={(e) => updateVal(Number(e.target.value))}
                        className="w-full min-h-[34px] px-2 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] text-[11.5px] font-mono outline-none focus:border-[#e85d2a]"
                      >
                        {spec.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }
                if (spec.type === 'ascii') {
                  return (
                    <label key={spec.id} className="space-y-1 text-[11px] sm:col-span-2">
                      <span className="text-[#98a0ae] block">{spec.label}</span>
                      <input
                        type="text"
                        value={String(value)}
                        onChange={(e) => updateVal(e.target.value)}
                        className="w-full min-h-[34px] px-2.5 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] text-[11.5px] font-mono outline-none focus:border-[#e85d2a]"
                      />
                    </label>
                  );
                }
                const numVal = Number(value) || 0;
                const min = spec.min ?? 0;
                const max = spec.max ?? 255;
                return (
                  <label key={spec.id} className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#98a0ae]">{spec.label}</span>
                      <span className="font-mono tabular-nums text-[#7f8796]">
                        0x{numVal.toString(16).toUpperCase().padStart(2, '0')}
                        {spec.convertToMm ? ` · ${(numVal / DOTS_PER_MM).toFixed(1)} mm` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={Math.min(max, Math.max(min, numVal))}
                        onChange={(e) => updateVal(Number(e.target.value))}
                        className="flex-1 accent-[#e85d2a]"
                      />
                      <input
                        type="number"
                        min={min}
                        max={max}
                        value={numVal}
                        onChange={(e) => updateVal(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
                        className="w-16 min-h-[32px] px-1.5 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] font-mono tabular-nums text-right text-[11.5px] outline-none focus:border-[#e85d2a]"
                      />
                    </div>
                    {spec.helper && <span className="text-[10px] text-[#6e7685] block">{spec.helper}</span>}
                  </label>
                );
              })}
            </div>
          )}

          {/* Editable byte-by-byte patch strip */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="text-[#8e96a6]">
                Assembled bytes ({assembledBytes.length} B) — tap any byte to edit
                {patchedBytes && <span className="text-amber-300"> · patched</span>}
              </span>
              {patchedBytes && (
                <button
                  type="button"
                  onClick={() => {
                    setPatchedBytes(null);
                    setEditingByteIdx(null);
                  }}
                  className="text-[#98a0ae] hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset bytes
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {assembledBytes.map((b, i) =>
                editingByteIdx === i ? (
                  <input
                    key={i}
                    type="text"
                    value={editingByteText}
                    onChange={(e) => setEditingByteText(e.target.value)}
                    onBlur={commitByteEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitByteEdit();
                      if (e.key === 'Escape') setEditingByteIdx(null);
                    }}
                    maxLength={4}
                    autoFocus
                    className="w-9 h-7 text-center rounded bg-[#0e0f12] border border-[#e85d2a] font-mono text-[11px] text-white outline-none"
                  />
                ) : (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setEditingByteIdx(i);
                      setEditingByteText(b.toString(16).toUpperCase().padStart(2, '0'));
                    }}
                    className="min-w-[30px] h-7 px-1.5 rounded bg-[#0e0f12] border border-[#2a2e39] hover:border-[#e85d2a] font-mono tabular-nums text-[11px] text-[#eceef2] transition-colors"
                  >
                    {b.toString(16).toUpperCase().padStart(2, '0')}
                  </button>
                )
              )}
            </div>
            {envelope && (
              <div className="font-mono text-[10px] text-[#7f8796] break-all">
                With envelope ({wrapWithEnvelope(assembledBytes).length} B): 00×12 · 10 FF FE 01 ·{' '}
                <span className="text-[#e85d2a]">{formatHex(assembledBytes)}</span> · 10 FF FE 45
              </div>
            )}
          </div>

          {/* Constructor actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] text-[#c5cbd6] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={envelope}
                onChange={(e) => setEnvelope(e.target.checked)}
                className="accent-[#e85d2a]"
              />
              Wrap in Fichero envelope (00×12 → Enable → Stop)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRawInput(formatHex(assembledBytes));
                  setInputMode('hex');
                  inputRef.current?.focus();
                }}
                className="px-2.5 py-1.5 rounded-md bg-[#23262e] hover:bg-[#2f333e] text-[11px] text-[#eceef2] whitespace-nowrap transition-colors"
              >
                Copy to input
              </button>
              <button
                type="button"
                onClick={() => appendSynthetic('rx', assembledBytes, 'Decoded from constructor')}
                className="px-2.5 py-1.5 rounded-md bg-[#23262e] hover:bg-[#2f333e] text-[11px] text-[#eceef2] whitespace-nowrap transition-colors"
              >
                Decode
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  sendBytes(assembledBytes, {
                    envelope,
                    note: selectedCmd.name,
                    historyLabel: formatHex(assembledBytes),
                  })
                }
                className="px-3 py-1.5 rounded-md bg-[#e85d2a] hover:bg-[#f06b39] disabled:opacity-50 text-[11px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Send className="w-3 h-3" />
                {busy ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pinned composer bar */}
      <div className="shrink-0 border-t border-[#23262e] bg-[#141519] px-2.5 sm:px-3 py-2 space-y-1.5">
        {(inputErr || previewTranslation) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            {inputErr ? (
              <span className="text-red-300">{inputErr}</span>
            ) : previewTranslation ? (
              <span className={`${toneClass(previewTranslation.tone)} truncate`}>
                Preview: {previewTranslation.headline}
              </span>
            ) : null}
          </div>
        )}

        <form onSubmit={handleSendInput} className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBuilderOpen((v) => !v)}
            title="Open command constructor"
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
            onClick={() => setInputMode((m) => (m === 'hex' ? 'ascii' : 'hex'))}
            title="Toggle Hex / ASCII input"
            className="min-h-[36px] px-2 rounded-md bg-[#0e0f12] border border-[#2a2e39] font-mono text-[10.5px] text-[#c5cbd6] hover:text-white shrink-0"
          >
            {inputMode === 'hex' ? 'HEX' : 'ASC'}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              if (inputErr) setInputErr(null);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={
              inputMode === 'hex'
                ? '1B 4A 28 · or paste reply hex (AA, FB 04, FF 10)…'
                : 'Type ASCII (supports \\r \\n \\x1b)…'
            }
            spellCheck={false}
            autoComplete="off"
            className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-md bg-[#0e0f12] border border-[#2a2e39] focus:border-[#e85d2a] outline-none font-mono text-[12px] text-[#eceef2] placeholder:text-[#565d6a]"
          />

          <button
            type="button"
            onClick={() => handleDecodeInput('rx')}
            title="Translate pasted bytes without sending"
            className="min-h-[36px] px-2.5 rounded-md bg-[#23262e] hover:bg-[#2f3440] text-[11px] font-medium text-[#eceef2] whitespace-nowrap shrink-0 transition-colors"
          >
            Decode
          </button>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[36px] px-3 rounded-md bg-[#e85d2a] hover:bg-[#f06b39] disabled:opacity-50 text-[11px] font-medium text-white whitespace-nowrap shrink-0 transition-colors"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
