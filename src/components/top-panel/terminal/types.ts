import {
  DEVICE_PROFILE_HINTS,
  TERM_CUSTOM_COMMANDS_STORAGE_KEY,
  TERM_HISTORY_MAX,
  TERM_HISTORY_STORAGE_KEY,
  TERM_RECENT_COMMANDS_MAX,
  TERM_RECENT_COMMANDS_STORAGE_KEY,
  TERM_SUBSET_PREFS_STORAGE_KEY,
} from '../../../constants/machineConfig';
import type { WirePacket } from '../../../utils/printerClient';
import {
  PROTOCOL_SUBSETS,
  formatHex,
  type ProtocolCommand,
  type ProtocolFamily,
  type ReadSubsetSelection,
  type SubsetSelection,
  type TranslationResult,
} from '../../../utils/printerProtocol';

export interface LocalWireEntry extends WirePacket {
  synthetic?: boolean;
}

export interface WireConversationItem {
  id: string;
  tx?: LocalWireEntry;
  replies: { entry: LocalWireEntry; deltaMs: number | null }[];
}

export interface SubsetPrefs {
  write: SubsetSelection;
  read: ReadSubsetSelection;
  linked: boolean;
}

export interface CustomSavedCommand {
  id: string;
  name: string;
  family: ProtocolFamily;
  bytes: number[];
  envelope?: boolean;
  createdAt: number;
}

export function customToProtocolCommand(custom: CustomSavedCommand): ProtocolCommand {
  return {
    id: custom.id,
    name: custom.name,
    family: custom.family,
    category: 'Probe / Alt',
    status: 'experimental',
    patternHex: formatHex(custom.bytes),
    description: 'User-saved custom frame from terminal decoder.',
    expectedReply: 'Custom / device-specific',
    tags: ['custom', 'saved', custom.name.toLowerCase()],
    needsEnvelope: custom.envelope,
    params: [],
    segments: [{ kind: 'fixed', bytes: custom.bytes }],
  };
}

export function detectProfileFromDeviceName(deviceName: string | null): ProtocolFamily | null {
  if (!deviceName) return null;
  for (const hint of DEVICE_PROFILE_HINTS) {
    if (hint.pattern.test(deviceName)) return hint.family;
  }
  return null;
}

export function loadSubsetPrefs(): SubsetPrefs {
  try {
    const raw = localStorage.getItem(TERM_SUBSET_PREFS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SubsetPrefs>;
      const validIds = new Set<string>(PROTOCOL_SUBSETS.map((s) => s.id));
      const write: SubsetSelection =
        p.write === 'all' || (p.write && validIds.has(p.write)) ? p.write : 'all';
      const read: ReadSubsetSelection =
        p.read === 'auto' || (p.read && validIds.has(p.read)) ? p.read : 'auto';
      return { write, read, linked: typeof p.linked === 'boolean' ? p.linked : true };
    }
  } catch {
    // ignore storage errors
  }
  return { write: 'all', read: 'auto', linked: true };
}

export function saveSubsetPrefs(prefs: SubsetPrefs): void {
  try {
    localStorage.setItem(TERM_SUBSET_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(TERM_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, TERM_HISTORY_MAX)
      : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: string[]): void {
  try {
    localStorage.setItem(TERM_HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, TERM_HISTORY_MAX)));
  } catch {
    // ignore storage errors
  }
}

export function loadRecentCommandIds(): string[] {
  try {
    const raw = localStorage.getItem(TERM_RECENT_COMMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, TERM_RECENT_COMMANDS_MAX)
      : [];
  } catch {
    return [];
  }
}

export function pushRecentCommandId(id: string, prev: string[]): string[] {
  const next = [id, ...prev.filter((x) => x !== id)].slice(0, TERM_RECENT_COMMANDS_MAX);
  try {
    localStorage.setItem(TERM_RECENT_COMMANDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadCustomCommands(): CustomSavedCommand[] {
  try {
    const raw = localStorage.getItem(TERM_CUSTOM_COMMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is CustomSavedCommand =>
        Boolean(x) &&
        typeof x.id === 'string' &&
        typeof x.name === 'string' &&
        Array.isArray(x.bytes) &&
        x.bytes.length > 0
    );
  } catch {
    return [];
  }
}

export function saveCustomCommands(items: CustomSavedCommand[]): void {
  try {
    localStorage.setItem(TERM_CUSTOM_COMMANDS_STORAGE_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

export function buildWireConversations(
  entries: readonly LocalWireEntry[]
): WireConversationItem[] {
  const items: WireConversationItem[] = [];
  let activeTxItem: WireConversationItem | null = null;

  for (const entry of entries) {
    if (entry.direction === 'tx') {
      activeTxItem = {
        id: `tx-${entry.id}`,
        tx: entry,
        replies: [],
      };
      items.push(activeTxItem);
    } else if (activeTxItem && entry.channel !== 'ff03' && entry.ts - activeTxItem.tx!.ts <= 8000) {
      activeTxItem.replies.push({
        entry,
        deltaMs: Math.max(0, entry.ts - activeTxItem.tx!.ts),
      });
    } else {
      items.push({
        id: `rx-${entry.id}`,
        replies: [{ entry, deltaMs: null }],
      });
    }
  }

  return items;
}

export function matchCustomCommandTranslation(
  bytes: readonly number[],
  customs: readonly CustomSavedCommand[]
): TranslationResult | null {
  for (const c of customs) {
    if (c.bytes.length === bytes.length && c.bytes.every((b, idx) => (b & 0xff) === (bytes[idx] & 0xff))) {
      return {
        known: true,
        headline: `Saved command: ${c.name}`,
        detail: `${formatHex(c.bytes)} · Custom saved frame`,
        family: c.family,
        matchSource: 'preferred',
        tone: 'ok',
        closest: [],
      };
    }
  }
  return null;
}
