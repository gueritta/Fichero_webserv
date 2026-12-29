import type { PrintJob } from '../types/studio';
import type { BleConnectPhase } from '../utils/printerClient';
import type { CommandSupportStatus, ProtocolCommand } from '../utils/printerProtocol';
import type { StudioLogEntry } from '../utils/studioLog';

// ---- Device / Discovery Configuration -----------------------------------

export const DEFAULT_DEVICE_LABEL = 'Fichero Device';

export const KNOWN_PRINTER_PREFIXES: readonly string[] = [
  'FICHERO',
  'Fichero',
  'AiYin',
  'Luck',
  'LX',
  '6181',
  'M02',
  'A4',
];

export const BRIDGE_DEFAULT_URL_PLACEHOLDER = 'http://127.0.0.1:8096';

export const BLE_CONNECT_STEPS: readonly { id: BleConnectPhase; label: string }[] = [
  { id: 'scanning', label: 'Find printer' },
  { id: 'connecting', label: 'Pair & link' },
  { id: 'subscribing', label: 'Ready channel' },
];

// ---- Battery, Heat Density, Speed & Roll Safety Thresholds --------------

export const LOW_BATTERY_THRESHOLD_DEFAULT = 20;
export const LOW_BATTERY_THRESHOLD_MIN = 5;
export const LOW_BATTERY_THRESHOLD_MAX = 50;
export const LOW_BATTERY_THRESHOLD_STEP = 5;

/** Roll remaining percentage safety thresholds. */
export const ROLL_PCT_WARN_THRESHOLD = 35;
export const ROLL_PCT_CRITICAL_THRESHOLD = 15;

/** Feed length (mm) at or above which an active-stop safety notice is shown. */
export const LONG_FEED_WARN_MM = 1000;

/**
 * Hardware print intensity / feed speed bounds.
 * Current firmware exposes density (1..10) and speed (1..5), not thermal head °C telemetry.
 */
export const MACHINE_DENSITY_BOUNDS = { min: 1, max: 10 } as const;
export const MACHINE_SPEED_BOUNDS = { min: 1, max: 5 } as const;

// ---- Roll Feed Presets & Persistence ------------------------------------

export const ROLL_FEED_STORAGE_KEY = 'fichero_studio_roll_feed_mm_v1';
export const ROLL_FEED_DEFAULT_MM = 50;

export const ROLL_FEED_OPTIONS: readonly { label: string; mm: number }[] = [
  { label: '5mm', mm: 5 },
  { label: '2cm', mm: 20 },
  { label: '5cm', mm: 50 },
  { label: '10cm', mm: 100 },
  { label: '20cm', mm: 200 },
  { label: '50cm', mm: 500 },
  { label: '100cm', mm: 1000 },
  { label: '200cm', mm: 2000 },
  { label: '500cm', mm: 5000 },
  { label: '750cm', mm: 7500 },
] as const;

// ---- Terminal, Decoder & Panel Geometry Bounds --------------------------

export type TerminalSubTab = 'console' | 'wire' | 'cli' | 'hex';
export type LogFilter = 'all' | 'warn' | 'error';
export type StreamFilter = 'all' | 'tx' | 'rx' | 'ff03';
export type WireViewMode = 'both' | 'decoded' | 'hex';

export interface QuickProbeConfig {
  label: string;
  hex: string;
  envelope?: boolean;
  kind?: 'raw' | 'test-stripe-1648x16';
}

export const TERM_HISTORY_STORAGE_KEY = 'fichero_ble_term_history_v1';
export const TERM_SUBSET_PREFS_STORAGE_KEY = 'fichero_ble_term_subsets_v1';
export const TERM_RECENT_COMMANDS_STORAGE_KEY = 'fichero_ble_term_recent_cmds_v1';
export const TERM_CUSTOM_COMMANDS_STORAGE_KEY = 'fichero_ble_term_custom_cmds_v1';
export const TERM_HISTORY_MAX = 40;
export const TERM_RECENT_COMMANDS_MAX = 6;
export const TERM_WIRE_BUFFER_UI_MAX = 350;
export const TERM_SEND_WAIT_REPLY_MS = 900;
export const TERM_DEFAULT_COMMAND_ID = 'escpos-feed-dots';

export const DEVICE_PROFILE_HINTS: readonly { pattern: RegExp; family: 'fichero' | 'escpos' | 'phomemo' | 'niimbot' | 'cat-printer' | 'tspl-cpcl' }[] = [
  { pattern: /fichero|aiyin|6181|luck|lx/i, family: 'fichero' },
  { pattern: /phomemo|m02|m110|d30|d35/i, family: 'phomemo' },
  { pattern: /niimbot|b1|b21|d11|d110/i, family: 'niimbot' },
  { pattern: /gb0|mx06|gt01|cat/i, family: 'cat-printer' },
  { pattern: /tspl|cpcl|zebra|tsc|xprinter/i, family: 'tspl-cpcl' },
];

export interface TerminalTabOption {
  id: TerminalSubTab;
  label: string;
  description: string;
}

export const TERMINAL_SUB_TABS: readonly TerminalTabOption[] = [
  { id: 'console', label: 'Console Log', description: 'Live studio & printer event log' },
  { id: 'wire', label: 'Packet Lab', description: 'Decode, probe & test BLE printer packets' },
  { id: 'cli', label: 'Command Prompt', description: 'Interactive studio CLI with history' },
  { id: 'hex', label: 'Raster Hex', description: 'Latest print bitmap bytes & GS v 0 header' },
];

export const DRAWER_TERMINAL_TABS: readonly TerminalTabOption[] = TERMINAL_SUB_TABS;

export const LOG_FILTERS: readonly LogFilter[] = ['all', 'warn', 'error'];

export const WIRE_STREAM_FILTERS: readonly { id: StreamFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tx', label: 'TX' },
  { id: 'rx', label: 'RX' },
  { id: 'ff03', label: 'FF03' },
];

export const WIRE_VIEW_MODES: readonly { id: WireViewMode; label: string }[] = [
  { id: 'both', label: 'Both' },
  { id: 'decoded', label: 'Text' },
  { id: 'hex', label: 'Hex' },
];

export const PROTOCOL_REFERENCE_URL = 'https://github.com/gueritta/fichero-protocol-re';
export const PROTOCOL_REFERENCE_LOCAL_PATH = 'docs/fichero-protocol-re/PRINTER-COMMAND-DICTIONARY.md';

export const QUICK_PROBES: readonly QuickProbeConfig[] = [
  { label: 'Model', hex: '10 FF 20 F0' },
  { label: 'Firmware', hex: '10 FF 20 F1' },
  { label: 'Battery', hex: '10 FF 50 F1' },
  { label: 'Status', hex: '10 FF 40' },
  { label: 'Info 70', hex: '10 FF 70' },
  { label: 'Wakeup', hex: '00 00 00 00 00 00 00 00 00 00 00 00' },
  { label: 'Feed 5 mm', hex: '1B 4A 28', envelope: true },
  { label: 'Retract 5 mm', hex: '1B 4B 28', envelope: true },
  { label: 'Stripe 1648×16', hex: '1D 76 30 00 CE 00 10 00', kind: 'test-stripe-1648x16' },
  { label: 'Recover', hex: '10 FF 04' },
  { label: 'Stop', hex: '10 FF FE 45' },
];

export const TOP_PANEL_MIN_HEIGHT_PX = 130;
export const TOP_PANEL_MIN_MAX_HEIGHT_PX = 240;
export const TOP_PANEL_MAX_HEIGHT_RATIO = 0.68;

// ---- Shared Visual Badge / Tone Maps ------------------------------------

export const LEVEL_BADGE: Record<StudioLogEntry['level'], string> = {
  info: 'text-[#8e96a6]',
  warn: 'text-amber-400',
  error: 'text-red-400',
  packet: 'text-[#e85d2a]',
};

export const SOURCE_COLOR: Record<StudioLogEntry['source'], string> = {
  preview: 'text-sky-400',
  print: 'text-[#e85d2a]',
  printer: 'text-emerald-400',
  assets: 'text-violet-400',
  scene: 'text-cyan-400',
  cli: 'text-amber-300',
  engine: 'text-[#c5cbd6]',
};

export const JOB_STATUS_BADGE: Record<PrintJob['status'], string> = {
  queued: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  printing: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  paused: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  sent: 'bg-[#262932] text-[#cfd4de] border-[#343844]',
  exported: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  aborted: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  failed: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export function getTranslationToneClass(tone: string): string {
  if (tone === 'ok') return 'text-emerald-300';
  if (tone === 'warn') return 'text-amber-300';
  if (tone === 'error') return 'text-red-300';
  if (tone === 'info') return 'text-sky-300';
  return 'text-[#b6bcc8]';
}

export function getCommandStatusToneClass(status: CommandSupportStatus | ProtocolCommand['status']): string {
  if (status === 'verified') return 'text-emerald-400';
  if (status === 'experimental') return 'text-amber-400';
  return 'text-sky-300';
}
