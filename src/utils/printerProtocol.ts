/**
 * Thermal printer protocol subsets for BOTH Write (TX command constructor)
 * and Read (RX response translation + fuzzy fallback across other subsets).
 *
 * Reference spec: https://github.com/gueritta/fichero-protocol-re
 * Local archive:  docs/fichero-protocol-re/PRINTER-COMMAND-DICTIONARY.md
 * Works completely offline inside both the desktop browser and Android WebView APK.
 */

import { DOTS_PER_MM, MAX_WIDTH_BYTES, MAX_WIDTH_DOTS } from '../types/studio';

export type ProtocolFamily =
  | 'fichero'
  | 'escpos'
  | 'phomemo'
  | 'niimbot'
  | 'cat-printer'
  | 'tspl-cpcl';

export type SubsetSelection = ProtocolFamily | 'all';
export type ReadSubsetSelection = ProtocolFamily | 'auto';
export type CommandSupportStatus = 'verified' | 'experimental' | 'alt-device';
export type CommandCategory =
  | 'Session'
  | 'Motion / Feed'
  | 'Status & Info'
  | 'Configuration'
  | 'Raster & Text'
  | 'Cutter / Gap'
  | 'Probe / Alt';

export interface CommandParamOption {
  value: number;
  label: string;
}

export type CommandParamType = 'u8' | 'u16le' | 'u16be' | 'enum' | 'ascii' | 'repeat';

export interface CommandParamSpec {
  id: string;
  label: string;
  type: CommandParamType;
  defaultValue: number | string;
  min?: number;
  max?: number;
  unit?: string;
  convertToMm?: boolean;
  options?: CommandParamOption[];
  helper?: string;
}

export type CommandSegment =
  | { kind: 'fixed'; bytes: number[] }
  | { kind: 'param'; paramId: string };

export interface ProtocolCommand {
  id: string;
  name: string;
  family: ProtocolFamily;
  category: CommandCategory;
  status: CommandSupportStatus;
  patternHex: string;
  description: string;
  expectedReply: string;
  notes?: string;
  tags: string[];
  needsEnvelope?: boolean;
  params: CommandParamSpec[];
  segments: CommandSegment[];
}

export interface ProtocolSubsetMeta {
  id: ProtocolFamily;
  label: string;
  shortLabel: string;
  framing: string;
  readSummary: string;
  writeSummary: string;
}

export const PROTOCOL_SUBSETS: readonly ProtocolSubsetMeta[] = [
  {
    id: 'fichero',
    label: 'Fichero / AiYin (FF00 BLE)',
    shortLabel: 'Fichero',
    framing: '10 FF ... / FF03',
    readSummary: 'AA/OK ACKs, FB xx flags, FF xx errors, FF03 credit/MTU, battery & ASCII info',
    writeSummary: 'Wakeup, session enable/stop, paper type, density, speed, info queries',
  },
  {
    id: 'escpos',
    label: 'ESC/POS Standard',
    shortLabel: 'ESC/POS',
    framing: '1B / 1D / 10 04',
    readSummary: 'DLE EOT status bitmasks, ESC v paper sensor, GS I IDs, XON/XOFF',
    writeSummary: 'ESC J/K feed/retract, ESC d/e lines, GS FF gap feed, init, cut, raster',
  },
  {
    id: 'phomemo',
    label: 'Phomemo M02 / D30',
    shortLabel: 'Phomemo',
    framing: '1F 11 ...',
    readSummary: '1F 11 / 1A vendor replies, battery %, firmware ASCII',
    writeSummary: '1F 11 11 retract probe, density, FW/battery/SN/head status queries',
  },
  {
    id: 'niimbot',
    label: 'Niimbot D11 / B21',
    shortLabel: 'Niimbot',
    framing: '55 55 ... AA AA',
    readSummary: '55 55 framed heartbeat, battery/temp/cover, info & print-end ACK',
    writeSummary: 'Heartbeat, device info, start/end print, RFID probe frames',
  },
  {
    id: 'cat-printer',
    label: 'Cat Printer (GB01 / MX06)',
    shortLabel: 'Cat',
    framing: '51 78 ... FF',
    readSummary: '51 78 framed state bitmask (paper, cover, temp, battery, busy)',
    writeSummary: 'Get state, feed forward, retract, set energy, set quality',
  },
  {
    id: 'tspl-cpcl',
    label: 'TSPL / CPCL Label Text',
    shortLabel: 'TSPL/CPCL',
    framing: 'ASCII \\r\\n',
    readSummary: 'TSPL ~!? 1-byte status flags, ASCII model/version strings',
    writeSummary: 'SELFTEST, FEED, BACKFEED, GAPDETECT, HOME, status/version queries',
  },
];

// Keep alias exported for any external imports
export const PROTOCOL_FAMILIES = PROTOCOL_SUBSETS;

export const FAMILY_LABEL: Record<ProtocolFamily, string> = {
  fichero: 'Fichero / AiYin',
  escpos: 'ESC/POS',
  phomemo: 'Phomemo',
  niimbot: 'Niimbot',
  'cat-printer': 'Cat Printer',
  'tspl-cpcl': 'TSPL / CPCL',
};

export const STATUS_LABEL: Record<CommandSupportStatus, string> = {
  verified: 'Verified',
  experimental: 'Experimental',
  'alt-device': 'Other subset',
};

function asciiBytes(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0xff) out.push(code);
  }
  return out;
}

export const PROTOCOL_COMMANDS: readonly ProtocolCommand[] = [
  // ---- Fichero / AiYin / Luck FF00 BLE ----
  {
    id: 'fichero-wakeup',
    name: 'Wakeup Null Bytes',
    family: 'fichero',
    category: 'Session',
    status: 'verified',
    patternHex: '00 × 12',
    description: 'Wakes the printer MCU from BLE sleep before sending a command session.',
    expectedReply: 'Usually silent (printer wakes radio/motor rail).',
    tags: ['wakeup', 'wake', 'null', 'zero', 'init', 'handshake', 'session'],
    params: [
      { id: 'count', label: 'Byte count', type: 'repeat', defaultValue: 12, min: 1, max: 64, unit: 'B', helper: '12 bytes is standard for FICHERO_6181' },
    ],
    segments: [{ kind: 'param', paramId: 'count' }],
  },
  {
    id: 'fichero-enable',
    name: 'Session Enable',
    family: 'fichero',
    category: 'Session',
    status: 'verified',
    patternHex: '10 FF FE 01',
    description: 'Opens an active print/control session on AiYin / Fichero / LuckPrinter BLE firmware.',
    expectedReply: 'Silent or FF03 flow-control credit frame (01 xx).',
    notes: 'Required before GS v 0 raster or ESC J motor feed commands.',
    tags: ['enable', 'start', 'session', 'open', 'handshake', 'fe01'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0xfe, 0x01] }],
  },
  {
    id: 'fichero-stop',
    name: 'Session Stop / Commit',
    family: 'fichero',
    category: 'Session',
    status: 'verified',
    patternHex: '10 FF FE 45',
    description: 'Closes the active print/control session and waits for printer completion ACK.',
    expectedReply: '0xAA (or ASCII "OK"). Error frames begin with 0xFF.',
    tags: ['stop', 'end', 'close', 'commit', 'finish', 'ack', 'fe45'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0xfe, 0x45] }],
  },
  {
    id: 'fichero-paper-type',
    name: 'Set Paper Type',
    family: 'fichero',
    category: 'Configuration',
    status: 'verified',
    patternHex: '10 FF 10 03 <type>',
    description: 'Selects media mode (Fichero6181.java: 01 label, 02 tag, 03 folder, 04 tattoo).',
    expectedReply: 'Silent or ACK inside session.',
    tags: ['paper', 'media', 'label', 'gap', 'continuous', 'roll', 'blackmark', 'tag', 'folder', 'tattoo'],
    needsEnvelope: true,
    params: [
      {
        id: 'type',
        label: 'Paper mode',
        type: 'enum',
        defaultValue: 0x01,
        options: [
          { value: 0x00, label: '00 — Continuous roll' },
          { value: 0x01, label: '01 — Label (6181 default)' },
          { value: 0x02, label: '02 — Tag / Black-mark' },
          { value: 0x03, label: '03 — Folder' },
          { value: 0x04, label: '04 — Tattoo' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0x10, 0x03] },
      { kind: 'param', paramId: 'type' },
    ],
  },
  {
    id: 'fichero-density',
    name: 'Set Print Density',
    family: 'fichero',
    category: 'Configuration',
    status: 'verified',
    patternHex: '10 FF 10 00 <level>',
    description: 'Adjusts thermal head burn darkness register (6181 accepts 0–5 and replies OK; 6–8 return ER).',
    expectedReply: '"OK" on 0–5, "ER" if out of range.',
    tags: ['density', 'darkness', 'burn', 'heat', 'concentration'],
    params: [
      { id: 'level', label: 'Density', type: 'u8', defaultValue: 3, min: 0, max: 10, helper: 'Hardware register accepts 0–5 (UI 1–10 scales proportionally)' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0x10, 0x00] },
      { kind: 'param', paramId: 'level' },
    ],
  },
  {
    id: 'fichero-speed',
    name: 'Set Print Speed',
    family: 'fichero',
    category: 'Configuration',
    status: 'verified',
    patternHex: '10 FF C0 <speed>',
    description: 'Sets thermal feed speed register (verified live on FICHERO_6181; note 10 FF 40 is status query).',
    expectedReply: '00 FF (ACK).',
    tags: ['speed', 'rate', 'feedrate', 'slow', 'fast', 'c0'],
    params: [
      { id: 'speed', label: 'Speed', type: 'u8', defaultValue: 3, min: 0, max: 5, helper: 'Typical range 1–5; live-verified 10 FF C0 03 → 00 FF' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0xc0] },
      { kind: 'param', paramId: 'speed' },
    ],
  },
  {
    id: 'fichero-auto-off',
    name: 'Set Auto Power-Off',
    family: 'fichero',
    category: 'Configuration',
    status: 'experimental',
    patternHex: '10 FF 12 <min>',
    description: 'Configures idle sleep timeout in minutes (0 may disable on supported firmware).',
    expectedReply: 'Silent or 0xAA.',
    tags: ['sleep', 'auto', 'off', 'power', 'timeout', 'shutdown'],
    params: [
      { id: 'minutes', label: 'Minutes', type: 'u8', defaultValue: 15, min: 0, max: 255, unit: 'min' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0x12] },
      { kind: 'param', paramId: 'minutes' },
    ],
  },
  {
    id: 'fichero-query-model',
    name: 'Query Model Name',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 20 F0',
    description: 'Reads the ASCII printer model identifier string over FF01.',
    expectedReply: 'ASCII string (e.g. "FICHERO_6181").',
    tags: ['model', 'name', 'info', 'id', 'query', 'f0'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x20, 0xf0] }],
  },
  {
    id: 'fichero-query-fw',
    name: 'Query Firmware Version',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 20 F1',
    description: 'Reads the firmware version string over FF01.',
    expectedReply: 'ASCII version string (e.g. "V1.02").',
    tags: ['firmware', 'version', 'fw', 'info', 'query', 'f1'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x20, 0xf1] }],
  },
  {
    id: 'fichero-query-serial',
    name: 'Query Serial Number',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 20 F2',
    description: 'Reads the printer serial number string over FF01.',
    expectedReply: 'ASCII serial string.',
    tags: ['serial', 'sn', 'info', 'query', 'f2'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x20, 0xf2] }],
  },
  {
    id: 'fichero-query-battery',
    name: 'Query Battery Level',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 50 F1',
    description: 'Reads battery level (often 2-byte big-endian mV or percent depending on firmware).',
    expectedReply: '2 bytes (e.g. 00 58 = 88% or 0F A0 = 4000 mV).',
    tags: ['battery', 'charge', 'voltage', 'power', 'percent', 'status', '50f1'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x50, 0xf1] }],
  },
  {
    id: 'fichero-query-status-40',
    name: 'Query Status / Flags (40)',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 40',
    description: 'Reads 1-byte fault/status bitfield (00=idle, 02=cover, 04=paper, 08=battery, 10/40=overheat).',
    expectedReply: '1 byte bitmask (e.g. 0x00 = ready).',
    tags: ['status', 'flags', 'cover', 'lid', 'overheat', 'paper', 'query', '40'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x40] }],
  },
  {
    id: 'fichero-query-info-70',
    name: 'Query Extended Info (70)',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 70',
    description: 'Returns pipe-delimited device identity (model|ble-mac|classic-mac|fw|sn|battery%|20).',
    expectedReply: 'ASCII e.g. "FICHERO_6181|...|V3.0.0_YC|<sn>|<batt>|20".',
    notes: 'The 7th field stays "20" across density changes and is NOT the density register.',
    tags: ['info', 'identity', 'mac', 'model', 'serial', 'battery', '70', 'pipe'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x70] }],
  },
  {
    id: 'fichero-query-density',
    name: 'Query Density Register (11)',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 11',
    description: 'Reads current hardware thermal density register (0–5) from FICHERO_6181.',
    expectedReply: '4 bytes: <d> 0F 00 FF (first byte is density register 0–5).',
    tags: ['density', 'query', 'get', 'register', '11'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x11] }],
  },
  {
    id: 'fichero-query-shuttime',
    name: 'Query Auto Shut-Time (13)',
    family: 'fichero',
    category: 'Status & Info',
    status: 'verified',
    patternHex: '10 FF 13',
    description: 'Reads configured idle auto power-off timeout in minutes.',
    expectedReply: '2 bytes big-endian minutes (e.g. 00 14 = 20 min).',
    tags: ['shut', 'sleep', 'timeout', 'power', 'minutes', '13', 'query'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x13] }],
  },
  {
    id: 'fichero-recovery',
    name: 'Fault Recovery (04)',
    family: 'fichero',
    category: 'Session',
    status: 'verified',
    patternHex: '10 FF 04',
    description: 'Clears recoverable fault/error latch (setRecoveryLuck; live-verified on FICHERO_6181).',
    expectedReply: 'ASCII "OK".',
    tags: ['recover', 'recovery', 'reset', 'clear', 'fault', 'error', '04'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x10, 0xff, 0x04] }],
  },
  {
    id: 'fichero-diag-challenge',
    name: 'Diagnostic Challenge (FF nn)',
    family: 'fichero',
    category: 'Probe / Alt',
    status: 'verified',
    patternHex: '10 FF FF <nn>',
    description: 'Firmware liveness nibble challenge (replies ((hi|lo)<<4) | (hi&lo); live-verified on 6181).',
    expectedReply: '1 byte (e.g. 0F→F0, 55→55, AA→AA).',
    tags: ['diag', 'challenge', 'probe', 'nibble', 'test', 'ffff'],
    params: [
      { id: 'nn', label: 'Challenge byte', type: 'u8', defaultValue: 0x0f, min: 0, max: 255, helper: 'Try 0F (expect F0), 55 (expect 55), AA (expect AA)' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0xff] },
      { kind: 'param', paramId: 'nn' },
    ],
  },
  {
    id: 'fichero-query-20-ext',
    name: 'Query Extended Info (10 FF 20 xx)',
    family: 'fichero',
    category: 'Probe / Alt',
    status: 'experimental',
    patternHex: '10 FF 20 <subcmd>',
    description: 'Probes sub-registers under AiYin info command 10 FF 20 (note: A0 speed-get has no reply on 6181).',
    expectedReply: 'ASCII string or raw bytes if supported.',
    tags: ['probe', 'info', '20', 'register', 'query', 'f3', 'f4', 'f5', 'a0'],
    params: [
      {
        id: 'subcmd',
        label: 'Sub-command',
        type: 'enum',
        defaultValue: 0xf3,
        options: [
          { value: 0xf0, label: 'F0 — Model' },
          { value: 0xf1, label: 'F1 — Firmware' },
          { value: 0xf2, label: 'F2 — Serial' },
          { value: 0xa0, label: 'A0 — Speed get (silent on 6181)' },
          { value: 0xf3, label: 'F3 — Probe' },
          { value: 0xf4, label: 'F4 — Probe' },
          { value: 0xf5, label: 'F5 — Probe' },
          { value: 0x00, label: '00 — Probe' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff, 0x20] },
      { kind: 'param', paramId: 'subcmd' },
    ],
  },
  {
    id: 'fichero-opcode-probe',
    name: 'AiYin Prefix Probe (10 FF gg ss)',
    family: 'fichero',
    category: 'Probe / Alt',
    status: 'experimental',
    patternHex: '10 FF <group> <subcmd>',
    description: 'Exploratory command builder for undocumented AiYin / LuckPrinter 10 FF opcodes.',
    expectedReply: 'Depends on firmware register.',
    tags: ['probe', '10ff', 'luck', 'aiyin', 'vendor', 'explore', 'custom'],
    params: [
      { id: 'group', label: 'Group byte', type: 'u8', defaultValue: 0x10, min: 0, max: 255, helper: 'e.g. 10, 12, 20, 30, 40, 50, FE' },
      { id: 'sub', label: 'Sub-opcode', type: 'u8', defaultValue: 0x01, min: 0, max: 255 },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0xff] },
      { kind: 'param', paramId: 'group' },
      { kind: 'param', paramId: 'sub' },
    ],
  },

  // ---- ESC/POS Standard ----
  {
    id: 'escpos-feed-dots',
    name: 'Feed Forward (ESC J n)',
    family: 'escpos',
    category: 'Motion / Feed',
    status: 'verified',
    patternHex: '1B 4A <dots>',
    description: 'Prints buffer (if any) and unrolls/feeds paper forward by n dots (~0.125 mm/dot at 203 DPI).',
    expectedReply: 'Silent while feeding; wrap in session envelope on FICHERO_6181.',
    tags: ['feed', 'unroll', 'forward', 'spool', 'escj', 'dots', 'advance', 'motor'],
    needsEnvelope: true,
    params: [
      { id: 'dots', label: 'Distance', type: 'u8', defaultValue: 80, min: 1, max: 255, unit: 'dots', convertToMm: true },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1b, 0x4a] },
      { kind: 'param', paramId: 'dots' },
    ],
  },
  {
    id: 'escpos-reverse-dots',
    name: 'Reverse Feed / Rewind (ESC K n)',
    family: 'escpos',
    category: 'Motion / Feed',
    status: 'verified',
    patternHex: '1B 4B <dots>',
    description: 'Verified on FICHERO_6181: retracts paper backward by n dots (~8 dots/mm; 255 dots ≈ 32 mm). Session envelope required.',
    expectedReply: 'Motor rewinds paper inside envelope (00×12 → 10 FF FE 01 → 1B 4B n → 10 FF FE 45). 10 FF 81 / 1F 11 are no-ops.',
    tags: ['retract', 'reverse', 'rewind', 'backfeed', 'spool', 'esck', 'backward', 'pull', 'motor'],
    needsEnvelope: true,
    params: [
      { id: 'dots', label: 'Distance', type: 'u8', defaultValue: 40, min: 1, max: 255, unit: 'dots', convertToMm: true },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1b, 0x4b] },
      { kind: 'param', paramId: 'dots' },
    ],
  },
  {
    id: 'escpos-feed-lines',
    name: 'Feed N Lines (ESC d n)',
    family: 'escpos',
    category: 'Motion / Feed',
    status: 'experimental',
    patternHex: '1B 64 <lines>',
    description: 'Advances paper forward by n text lines.',
    expectedReply: 'Silent while feeding.',
    tags: ['feed', 'lines', 'unroll', 'escd', 'advance'],
    needsEnvelope: true,
    params: [
      { id: 'lines', label: 'Lines', type: 'u8', defaultValue: 3, min: 1, max: 255, unit: 'lines' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1b, 0x64] },
      { kind: 'param', paramId: 'lines' },
    ],
  },
  {
    id: 'escpos-reverse-lines',
    name: 'Reverse N Lines (ESC e n)',
    family: 'escpos',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: '1B 65 <lines>',
    description: 'ESC/POS reverse feed by n text lines (rare on pocket thermal printers).',
    expectedReply: 'Silent ignore or FF 10 if unsupported.',
    tags: ['retract', 'reverse', 'lines', 'esce', 'backfeed'],
    needsEnvelope: true,
    params: [
      { id: 'lines', label: 'Lines', type: 'u8', defaultValue: 1, min: 1, max: 255, unit: 'lines' },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1b, 0x65] },
      { kind: 'param', paramId: 'lines' },
    ],
  },
  {
    id: 'escpos-form-feed-gap',
    name: 'Form Feed to Gap (GS FF)',
    family: 'escpos',
    category: 'Cutter / Gap',
    status: 'alt-device',
    patternHex: '1D 0C',
    description: 'Feeds forward to next gap on D11s/label units (FICHERO_6181 uses ESC J 1B 4A 50 instead).',
    expectedReply: 'Advances until gap detected on label units.',
    tags: ['gap', 'label', 'formfeed', 'align', 'calibrate', '1d0c', 'feed'],
    needsEnvelope: true,
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x1d, 0x0c] }],
  },
  {
    id: 'escpos-init',
    name: 'Initialize Printer (ESC @)',
    family: 'escpos',
    category: 'Session',
    status: 'verified',
    patternHex: '1B 40',
    description: 'Clears print buffer and resets ESC/POS formatting modes to power-on defaults.',
    expectedReply: 'Silent.',
    tags: ['init', 'reset', 'clear', 'esc@', '1b40'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x1b, 0x40] }],
  },
  {
    id: 'escpos-lf',
    name: 'Line Feed (LF)',
    family: 'escpos',
    category: 'Motion / Feed',
    status: 'verified',
    patternHex: '0A',
    description: 'Prints current text line buffer and feeds one line.',
    expectedReply: 'Silent.',
    tags: ['lf', 'newline', 'linefeed', '0a'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x0a] }],
  },
  {
    id: 'escpos-dle-eot',
    name: 'Real-Time Status (DLE EOT n)',
    family: 'escpos',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '10 04 <n>',
    description: 'Standard ESC/POS real-time status query (printer, offline, error, paper sensor).',
    expectedReply: '1 status byte with fixed bits 0x12.',
    tags: ['status', 'dle', 'eot', 'paper', 'error', 'offline', 'cover', 'sensor'],
    params: [
      {
        id: 'n',
        label: 'Status group',
        type: 'enum',
        defaultValue: 1,
        options: [
          { value: 1, label: '01 — Printer online status' },
          { value: 2, label: '02 — Offline cause (cover/feed)' },
          { value: 3, label: '03 — Error status (cutter/head)' },
          { value: 4, label: '04 — Roll paper sensor' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x10, 0x04] },
      { kind: 'param', paramId: 'n' },
    ],
  },
  {
    id: 'escpos-paper-sensor',
    name: 'Transmit Paper Sensor (ESC v)',
    family: 'escpos',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '1B 76',
    description: 'Returns paper-end / near-end sensor byte on ESC/POS printers.',
    expectedReply: '1 byte (0x00 = paper OK, 0x0C = paper out).',
    tags: ['paper', 'sensor', 'empty', 'out', '1b76'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x1b, 0x76] }],
  },
  {
    id: 'escpos-printer-id',
    name: 'Transmit Printer ID (GS I n)',
    family: 'escpos',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '1D 49 <n>',
    description: 'Queries model ID, type, ROM version, or manufacturer name in ESC/POS.',
    expectedReply: '1 byte ID or null-terminated ASCII string starting with 0x5F.',
    tags: ['id', 'model', 'rom', 'manufacturer', '1d49'],
    params: [
      {
        id: 'n',
        label: 'ID field',
        type: 'enum',
        defaultValue: 0x01,
        options: [
          { value: 0x01, label: '01 — Printer model ID' },
          { value: 0x02, label: '02 — Type ID' },
          { value: 0x03, label: '03 — Firmware version' },
          { value: 0x41, label: '41 — Firmware string' },
          { value: 0x42, label: '42 — Manufacturer' },
          { value: 0x43, label: '43 — Printer name' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1d, 0x49] },
      { kind: 'param', paramId: 'n' },
    ],
  },
  {
    id: 'escpos-cut',
    name: 'Cut Paper (GS V m)',
    family: 'escpos',
    category: 'Cutter / Gap',
    status: 'alt-device',
    patternHex: '1D 56 <mode>',
    description: 'Triggers full or partial cutter on printers equipped with a blade.',
    expectedReply: 'Silent (ignored on manual tear-bar printers).',
    tags: ['cut', 'cutter', 'partial', 'full', '1d56'],
    params: [
      {
        id: 'mode',
        label: 'Cut mode',
        type: 'enum',
        defaultValue: 0x01,
        options: [
          { value: 0x00, label: '00 — Full cut' },
          { value: 0x01, label: '01 — Partial cut' },
          { value: 0x30, label: '30 — Full cut (alt)' },
          { value: 0x31, label: '31 — Partial cut (alt)' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1d, 0x56] },
      { kind: 'param', paramId: 'mode' },
    ],
  },
  {
    id: 'escpos-raster-header',
    name: 'Raster Image Header (GS v 0)',
    family: 'escpos',
    category: 'Raster & Text',
    status: 'verified',
    patternHex: '1D 76 30 <m> <xL xH> <yL yH>',
    description: 'Starts a 1-bit packed raster bitmap transfer (follow with widthBytes × heightRows data bytes).',
    expectedReply: 'Consumes width × height bytes; do not send header without payload.',
    tags: ['raster', 'bitmap', 'image', 'gsv0', '1d7630', 'print'],
    params: [
      {
        id: 'mode',
        label: 'Scale mode',
        type: 'enum',
        defaultValue: 0,
        options: [
          { value: 0, label: '00 — Normal' },
          { value: 1, label: '01 — Double width' },
          { value: 2, label: '02 — Double height' },
          { value: 3, label: '03 — Quad' },
        ],
      },
      { id: 'wBytes', label: 'Width (bytes)', type: 'u16le', defaultValue: 48, min: 1, max: MAX_WIDTH_BYTES, unit: 'B', helper: `Max ${MAX_WIDTH_BYTES} B = ${MAX_WIDTH_DOTS} dots (CE 00 · 216 mm head); >${MAX_WIDTH_BYTES} B locks up 6181` },
      { id: 'height', label: 'Height (dots)', type: 'u16le', defaultValue: 8, min: 1, max: 2000, unit: 'dots', convertToMm: true },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1d, 0x76, 0x30] },
      { kind: 'param', paramId: 'mode' },
      { kind: 'param', paramId: 'wBytes' },
      { kind: 'param', paramId: 'height' },
    ],
  },
  {
    id: 'escpos-text-line',
    name: 'Raw ASCII Text + LF',
    family: 'escpos',
    category: 'Raster & Text',
    status: 'experimental',
    patternHex: '<text> 0A',
    description: 'Sends plain ASCII characters followed by LF (0x0A). Works on text-mode ESC/POS printers.',
    expectedReply: 'Prints text line if printer supports resident fonts.',
    tags: ['text', 'ascii', 'hello', 'test', 'print', 'string'],
    needsEnvelope: true,
    params: [
      { id: 'text', label: 'Text', type: 'ascii', defaultValue: 'TEST 123' },
    ],
    segments: [
      { kind: 'param', paramId: 'text' },
      { kind: 'fixed', bytes: [0x0a] },
    ],
  },

  // ---- Phomemo M02 / D30 (1F 11) Subset ----
  {
    id: 'phomemo-reverse-1f11',
    name: 'Retract / Feed Probe (1F 11 11 n)',
    family: 'phomemo',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: '1F 11 11 <n>',
    description: 'Phomemo M02 / D30 vendor feed/retract probe (typically silent on AiYin/Fichero D11s).',
    expectedReply: '0x1A status or silent.',
    tags: ['retract', 'reverse', '1f11', 'phomemo', 'm02', 'probe', 'backfeed', 'spool'],
    params: [
      { id: 'n', label: 'Steps', type: 'u8', defaultValue: 0x0a, min: 0, max: 255 },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1f, 0x11, 0x11] },
      { kind: 'param', paramId: 'n' },
    ],
  },
  {
    id: 'phomemo-density',
    name: 'Set Density (1F 11 02 n)',
    family: 'phomemo',
    category: 'Configuration',
    status: 'alt-device',
    patternHex: '1F 11 02 <level>',
    description: 'Sets Phomemo thermal head darkness/density register.',
    expectedReply: 'Silent or ACK byte.',
    tags: ['phomemo', 'density', 'darkness', 'heat', '1f1102'],
    params: [
      { id: 'level', label: 'Density', type: 'u8', defaultValue: 3, min: 1, max: 15 },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1f, 0x11, 0x02] },
      { kind: 'param', paramId: 'level' },
    ],
  },
  {
    id: 'phomemo-status-1f11',
    name: 'Device Query (1F 11 cmd)',
    family: 'phomemo',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '1F 11 <cmd>',
    description: 'Phomemo/D30 family status/version/battery/serial query commands.',
    expectedReply: '1A xx framed bytes or ASCII string.',
    tags: ['phomemo', '1f11', 'status', 'battery', 'firmware', 'serial', 'probe'],
    params: [
      {
        id: 'cmd',
        label: 'Sub-command',
        type: 'enum',
        defaultValue: 0x08,
        options: [
          { value: 0x07, label: '07 — Query firmware' },
          { value: 0x08, label: '08 — Query battery' },
          { value: 0x09, label: '09 — Query serial' },
          { value: 0x0a, label: '0A — Query status' },
          { value: 0x0b, label: '0B — Query printhead' },
          { value: 0x24, label: '24 — Reset / init' },
          { value: 0x25, label: '25 — Paper mode query' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x1f, 0x11] },
      { kind: 'param', paramId: 'cmd' },
    ],
  },

  // ---- Niimbot D11 / B21 (55 55 ... AA AA) Subset ----
  {
    id: 'niimbot-heartbeat',
    name: 'Heartbeat / Status (55 55 40)',
    family: 'niimbot',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '55 55 40 01 01 40 AA AA',
    description: 'Niimbot D11/B21 heartbeat packet returning battery, cover, and temperature.',
    expectedReply: '55 55 41 <len> <data...> <xor> AA AA.',
    tags: ['niimbot', 'd11', 'b21', '5555', 'heartbeat', 'status', 'battery'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x55, 0x55, 0x40, 0x01, 0x01, 0x40, 0xaa, 0xaa] }],
  },
  {
    id: 'niimbot-get-info',
    name: 'Get Device Info (55 55 40)',
    family: 'niimbot',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '55 55 40 01 <id> <chk> AA AA',
    description: 'Queries Niimbot metadata field (note: adjust checksum byte when changing field ID).',
    expectedReply: '55 55 48/49 ... AA AA.',
    tags: ['niimbot', 'info', 'model', 'serial', 'battery', '5555'],
    params: [
      {
        id: 'field',
        label: 'Info field',
        type: 'enum',
        defaultValue: 0x0a,
        options: [
          { value: 0x01, label: '01 — Density' },
          { value: 0x02, label: '02 — Print speed' },
          { value: 0x08, label: '08 — Device type' },
          { value: 0x09, label: '09 — Software version' },
          { value: 0x0a, label: '0A — Battery %' },
          { value: 0x0b, label: '0B — Serial number' },
        ],
      },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x55, 0x55, 0x40, 0x01] },
      { kind: 'param', paramId: 'field' },
      { kind: 'fixed', bytes: [0x00, 0xaa, 0xaa] },
    ],
  },
  {
    id: 'niimbot-print-start',
    name: 'Start Print Session (55 55 01)',
    family: 'niimbot',
    category: 'Session',
    status: 'alt-device',
    patternHex: '55 55 01 01 01 01 AA AA',
    description: 'Begins a Niimbot label print session.',
    expectedReply: '55 55 02 01 01 02 AA AA.',
    tags: ['niimbot', 'start', 'print', 'session', '5555'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x55, 0x55, 0x01, 0x01, 0x01, 0x01, 0xaa, 0xaa] }],
  },
  {
    id: 'niimbot-print-end',
    name: 'End Print Session (55 55 F3)',
    family: 'niimbot',
    category: 'Session',
    status: 'alt-device',
    patternHex: '55 55 F3 01 01 F3 AA AA',
    description: 'Closes a Niimbot label print session.',
    expectedReply: '55 55 F4 01 01 F4 AA AA.',
    tags: ['niimbot', 'end', 'stop', 'session', '5555'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x55, 0x55, 0xf3, 0x01, 0x01, 0xf3, 0xaa, 0xaa] }],
  },

  // ---- Cat Printer (GB01 / MX06 / 51 78) Subset ----
  {
    id: 'cat-get-state',
    name: 'Get State (51 78 A3)',
    family: 'cat-printer',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '51 78 A3 00 01 00 00 00 FF',
    description: 'Queries battery / paper / temp state on GB01/MX06 "Cat Printer" clones.',
    expectedReply: '51 78 A3 01 01 00 <flags> <crc> FF.',
    tags: ['cat', 'gb01', 'mx06', '5178', 'state', 'status', 'battery'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x51, 0x78, 0xa3, 0x00, 0x01, 0x00, 0x00, 0x00, 0xff] }],
  },
  {
    id: 'cat-feed-paper',
    name: 'Feed Paper (51 78 A1)',
    family: 'cat-printer',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: '51 78 A1 00 02 00 <lo hi> 00 FF',
    description: 'Feeds paper on GB01/MX06 cat printers (16-bit LE dot count; CRC byte placeholder 00).',
    expectedReply: '51 78 ACK on cat printer clones.',
    tags: ['cat', 'gb01', 'mx06', '5178', 'feed', 'unroll', 'paper'],
    params: [
      { id: 'steps', label: 'Steps', type: 'u16le', defaultValue: 48, min: 1, max: 1000, unit: 'dots', convertToMm: true },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x51, 0x78, 0xa1, 0x00, 0x02, 0x00] },
      { kind: 'param', paramId: 'steps' },
      { kind: 'fixed', bytes: [0x00, 0xff] },
    ],
  },
  {
    id: 'cat-retract-paper',
    name: 'Retract Paper (51 78 A0)',
    family: 'cat-printer',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: '51 78 A0 00 02 00 <lo hi> 00 FF',
    description: 'Retracts paper on GB01/MX06 cat printers (CRC byte depends on payload).',
    expectedReply: 'ACK on cat printer hardware that supports reverse stepping.',
    tags: ['cat', 'gb01', 'mx06', '5178', 'retract', 'reverse', 'backfeed'],
    params: [
      { id: 'steps', label: 'Steps', type: 'u16le', defaultValue: 24, min: 1, max: 500, unit: 'dots', convertToMm: true },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x51, 0x78, 0xa0, 0x00, 0x02, 0x00] },
      { kind: 'param', paramId: 'steps' },
      { kind: 'fixed', bytes: [0x00, 0xff] },
    ],
  },
  {
    id: 'cat-set-energy',
    name: 'Set Thermal Energy (51 78 AF)',
    family: 'cat-printer',
    category: 'Configuration',
    status: 'alt-device',
    patternHex: '51 78 AF 00 02 00 <lo hi> 00 FF',
    description: 'Sets burn energy on GB01/MX06 clones (typical 0x2000–0xFFFF).',
    expectedReply: 'Silent or ACK.',
    tags: ['cat', 'energy', 'density', 'darkness', 'heat', '5178'],
    params: [
      { id: 'energy', label: 'Energy', type: 'u16le', defaultValue: 16000, min: 1000, max: 65535 },
    ],
    segments: [
      { kind: 'fixed', bytes: [0x51, 0x78, 0xaf, 0x00, 0x02, 0x00] },
      { kind: 'param', paramId: 'energy' },
      { kind: 'fixed', bytes: [0x00, 0xff] },
    ],
  },

  // ---- TSPL / CPCL Text Commands ----
  {
    id: 'tspl-self-test',
    name: 'TSPL Self Test',
    family: 'tspl-cpcl',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: 'ASCII "SELFTEST\\r\\n"',
    description: 'Prints hardware self-test sheet on TSPL label printers.',
    expectedReply: 'Prints diagnostic sheet on TSPL firmware.',
    tags: ['tspl', 'selftest', 'test', 'info'],
    params: [],
    segments: [{ kind: 'fixed', bytes: asciiBytes('SELFTEST\r\n') }],
  },
  {
    id: 'tspl-status',
    name: 'TSPL Real-Time Status (~!?)',
    family: 'tspl-cpcl',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '1B 21 3F',
    description: 'Queries immediate 1-byte status flags on TSPL printers (lid, jam, paper, pause).',
    expectedReply: '1 status byte bitmask (0x00 = normal).',
    tags: ['tspl', 'status', 'sensor', 'cover', 'paper', '1b213f'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x1b, 0x21, 0x3f] }],
  },
  {
    id: 'tspl-model',
    name: 'TSPL Query Model (ESC ! T)',
    family: 'tspl-cpcl',
    category: 'Status & Info',
    status: 'alt-device',
    patternHex: '1B 21 54',
    description: 'Returns TSPL printer model name string.',
    expectedReply: 'ASCII model string.',
    tags: ['tspl', 'model', 'name', 'info', '1b2154'],
    params: [],
    segments: [{ kind: 'fixed', bytes: [0x1b, 0x21, 0x54] }],
  },
  {
    id: 'tspl-feed',
    name: 'TSPL Feed Dots',
    family: 'tspl-cpcl',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: 'ASCII "FEED <n>\\r\\n"',
    description: 'Advances label by n dots on TSPL printers.',
    expectedReply: 'Silent.',
    tags: ['tspl', 'feed', 'unroll', 'dots'],
    params: [
      { id: 'dots', label: 'Dots', type: 'ascii', defaultValue: '80' },
    ],
    segments: [
      { kind: 'fixed', bytes: asciiBytes('FEED ') },
      { kind: 'param', paramId: 'dots' },
      { kind: 'fixed', bytes: [0x0d, 0x0a] },
    ],
  },
  {
    id: 'tspl-backfeed',
    name: 'TSPL Backfeed / Retract',
    family: 'tspl-cpcl',
    category: 'Motion / Feed',
    status: 'alt-device',
    patternHex: 'ASCII "BACKFEED <n>\\r\\n"',
    description: 'Retracts label by n dots on TSPL label printers with motorized backfeed.',
    expectedReply: 'Silent.',
    tags: ['tspl', 'backfeed', 'retract', 'reverse', 'spool'],
    params: [
      { id: 'dots', label: 'Dots', type: 'ascii', defaultValue: '40' },
    ],
    segments: [
      { kind: 'fixed', bytes: asciiBytes('BACKFEED ') },
      { kind: 'param', paramId: 'dots' },
      { kind: 'fixed', bytes: [0x0d, 0x0a] },
    ],
  },
  {
    id: 'tspl-gap-detect',
    name: 'TSPL Gap Detect / Home',
    family: 'tspl-cpcl',
    category: 'Cutter / Gap',
    status: 'alt-device',
    patternHex: 'ASCII "GAPDETECT\\r\\n"',
    description: 'Calibrates gap sensor on TSPL thermal label printers.',
    expectedReply: 'Feeds 1–2 labels to calibrate sensor.',
    tags: ['tspl', 'gap', 'calibrate', 'sensor', 'home'],
    params: [],
    segments: [{ kind: 'fixed', bytes: asciiBytes('GAPDETECT\r\n') }],
  },
];

export function getDefaultParamValues(cmd: ProtocolCommand): Record<string, number | string> {
  const values: Record<string, number | string> = {};
  for (const p of cmd.params) {
    values[p.id] = p.defaultValue;
  }
  return values;
}

export function assembleCommandBytes(
  cmd: ProtocolCommand,
  values: Record<string, number | string>
): number[] {
  const out: number[] = [];
  const paramMap = new Map(cmd.params.map((p) => [p.id, p]));
  for (const seg of cmd.segments) {
    if (seg.kind === 'fixed') {
      out.push(...seg.bytes);
      continue;
    }
    const spec = paramMap.get(seg.paramId);
    if (!spec) continue;
    const raw = values[spec.id] ?? spec.defaultValue;
    if (spec.type === 'u8' || spec.type === 'enum') {
      const n = Math.max(0, Math.min(255, Math.round(Number(raw) || 0)));
      out.push(n & 0xff);
    } else if (spec.type === 'u16le') {
      const n = Math.max(0, Math.min(65535, Math.round(Number(raw) || 0)));
      out.push(n & 0xff, (n >> 8) & 0xff);
    } else if (spec.type === 'u16be') {
      const n = Math.max(0, Math.min(65535, Math.round(Number(raw) || 0)));
      out.push((n >> 8) & 0xff, n & 0xff);
    } else if (spec.type === 'repeat') {
      const count = Math.max(spec.min ?? 1, Math.min(spec.max ?? 64, Math.round(Number(raw) || 12)));
      for (let i = 0; i < count; i++) out.push(0x00);
    } else if (spec.type === 'ascii') {
      const s = String(raw ?? '');
      for (let i = 0; i < s.length; i++) {
        out.push(s.charCodeAt(i) & 0x7f);
      }
    }
  }
  return out;
}

export function wrapWithEnvelope(payload: number[]): number[] {
  return [
    ...new Array<number>(12).fill(0x00),
    0x10, 0xff, 0xfe, 0x01,
    ...payload,
    0x10, 0xff, 0xfe, 0x45,
  ];
}

export type ByteRole = 'opcode' | 'param' | 'envelope';

export interface AnnotatedByte {
  index: number;
  value: number;
  role: ByteRole;
  label: string;
  paramId?: string;
}

export function describeAssembledBytes(
  cmd: ProtocolCommand,
  values: Record<string, number | string>,
  patchedBytes: readonly number[] | null
): AnnotatedByte[] {
  const result: AnnotatedByte[] = [];
  const paramMap = new Map(cmd.params.map((p) => [p.id, p]));
  const rawBytes = patchedBytes ?? assembleCommandBytes(cmd, values);
  let cursor = 0;

  for (const seg of cmd.segments) {
    if (seg.kind === 'fixed') {
      for (let i = 0; i < seg.bytes.length; i++) {
        if (cursor >= rawBytes.length) break;
        const val = rawBytes[cursor];
        result.push({
          index: cursor,
          value: val & 0xff,
          role: 'opcode',
          label: cursor === 0 ? 'CMD' : 'OP',
        });
        cursor++;
      }
      continue;
    }

    const spec = paramMap.get(seg.paramId);
    if (!spec) continue;
    const raw = values[spec.id] ?? spec.defaultValue;
    let byteCount = 1;
    if (spec.type === 'u16le' || spec.type === 'u16be') {
      byteCount = 2;
    } else if (spec.type === 'repeat') {
      byteCount = Math.max(spec.min ?? 1, Math.min(spec.max ?? 64, Math.round(Number(raw) || 12)));
    } else if (spec.type === 'ascii') {
      byteCount = String(raw ?? '').length;
    }

    for (let i = 0; i < byteCount; i++) {
      if (cursor >= rawBytes.length) break;
      let label = spec.id.slice(0, 6);
      if (spec.type === 'u16le') label = i === 0 ? `${spec.id.slice(0, 3)}.L` : `${spec.id.slice(0, 3)}.H`;
      else if (spec.type === 'u16be') label = i === 0 ? `${spec.id.slice(0, 3)}.H` : `${spec.id.slice(0, 3)}.L`;
      else if (spec.type === 'repeat') label = '00';
      else if (spec.type === 'ascii') label = 'ASC';

      result.push({
        index: cursor,
        value: rawBytes[cursor] & 0xff,
        role: 'param',
        label,
        paramId: spec.id,
      });
      cursor++;
    }
  }

  while (cursor < rawBytes.length) {
    result.push({
      index: cursor,
      value: rawBytes[cursor] & 0xff,
      role: 'opcode',
      label: 'EXT',
    });
    cursor++;
  }

  return result;
}

export function formatHex(bytes: readonly number[] | Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    parts.push((bytes[i] & 0xff).toString(16).toUpperCase().padStart(2, '0'));
  }
  return parts.join(' ');
}

export function formatAsciiPreview(bytes: readonly number[] | Uint8Array): string {
  let out = '';
  let printable = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] & 0xff;
    if (b >= 32 && b < 127) {
      out += String.fromCharCode(b);
      printable++;
    } else if (b === 0x0a) {
      out += '\\n';
    } else if (b === 0x0d) {
      out += '\\r';
    } else {
      out += '.';
    }
  }
  return printable > 0 ? out : '';
}

export function parseComposerInput(
  input: string,
  mode: 'hex' | 'ascii'
): { ok: true; bytes: number[] } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter hex bytes or pick a command.' };

  if (mode === 'ascii') {
    const bytes: number[] = [];
    for (let i = 0; i < input.length; i++) {
      if (input[i] === '\\' && i + 1 < input.length) {
        const next = input[i + 1];
        if (next === 'n') { bytes.push(0x0a); i++; continue; }
        if (next === 'r') { bytes.push(0x0d); i++; continue; }
        if (next === 't') { bytes.push(0x09); i++; continue; }
        if (next === '0') { bytes.push(0x00); i++; continue; }
        if (next === 'x' && i + 3 < input.length) {
          const hex = input.slice(i + 2, i + 4);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            bytes.push(parseInt(hex, 16));
            i += 3;
            continue;
          }
        }
        if (next === '\\') { bytes.push(0x5c); i++; continue; }
      }
      bytes.push(input.charCodeAt(i) & 0xff);
    }
    return { ok: true, bytes };
  }

  const bytes: number[] = [];
  const tokenRegex = /"([^"]*)"|'([^']*)'|0x([0-9a-fA-F]+)|([0-9a-fA-F]+)/g;
  const residual = trimmed
    .replace(/[,;:\s]+/g, ' ')
    .replace(tokenRegex, '')
    .trim();
  if (residual.length > 0) {
    return { ok: false, error: `Invalid hex token near "${residual.slice(0, 12)}"` };
  }

  tokenRegex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(trimmed)) !== null) {
    if (m[1] !== undefined || m[2] !== undefined) {
      const str = m[1] ?? m[2];
      for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 0xff);
      continue;
    }
    const hexStr = m[3] ?? m[4];
    if (!hexStr) continue;
    if (hexStr.length === 1) {
      bytes.push(parseInt(hexStr, 16));
    } else if (hexStr.length % 2 === 0) {
      for (let i = 0; i < hexStr.length; i += 2) {
        bytes.push(parseInt(hexStr.slice(i, i + 2), 16));
      }
    } else {
      return { ok: false, error: `Odd-length hex group "${hexStr}" (pad with leading 0).` };
    }
  }

  if (bytes.length === 0) return { ok: false, error: 'No bytes found.' };
  return { ok: true, bytes };
}

export function searchProtocolCommands(
  query: string,
  familyFilter: SubsetSelection
): ProtocolCommand[] {
  const q = query.trim().toLowerCase();
  const compactQ = q.replace(/\s+/g, '');
  return PROTOCOL_COMMANDS.filter((cmd) => {
    if (familyFilter !== 'all' && cmd.family !== familyFilter) return false;
    if (!q) return true;
    const hay = [
      cmd.name,
      cmd.patternHex,
      cmd.patternHex.replace(/\s+/g, ''),
      cmd.description,
      cmd.category,
      cmd.family,
      FAMILY_LABEL[cmd.family],
      ...cmd.tags,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q) || (compactQ.length >= 2 && hay.includes(compactQ));
  });
}

// ---- Per-subset RX decoders + fuzzy matcher ----

export interface ClosestMatchSuggestion {
  commandId?: string;
  title: string;
  family: ProtocolFamily;
  status: CommandSupportStatus;
  patternHex: string;
  exampleBytes?: number[];
  score: number;
  reason: string;
}

export interface TranslationResult {
  known: boolean;
  headline: string;
  detail?: string;
  family?: ProtocolFamily;
  /** Whether the decode matched the user's selected Read subset, fell back to another subset, or ran in Auto mode. */
  matchSource?: 'preferred' | 'fallback' | 'auto';
  tone: 'ok' | 'info' | 'warn' | 'error' | 'unknown';
  closest: ClosestMatchSuggestion[];
}

interface RxDecodeContext {
  channel?: 'ff01' | 'ff02' | 'ff03' | 'bridge';
  lastTxBytes: readonly number[] | null;
}

function dotsToMmText(dots: number): string {
  return `${(dots / DOTS_PER_MM).toFixed(1)} mm`;
}

function decodeBits(byte: number, bits: Array<[number, string]>): string[] {
  return bits.filter(([mask]) => (byte & mask) !== 0).map(([, label]) => label);
}

function isMostlyPrintableAscii(bytes: readonly number[]): boolean {
  if (bytes.length < 2) return false;
  let printable = 0;
  for (const b of bytes) {
    if (b >= 32 && b < 127) printable++;
    else if (b !== 0x0a && b !== 0x0d && b !== 0x00) return false;
  }
  return printable >= Math.max(2, bytes.length - 1);
}

type SubsetRxDecoder = (arr: number[], ctx: RxDecodeContext) => Omit<TranslationResult, 'closest' | 'matchSource'> | null;

const RX_DECODERS: Record<ProtocolFamily, SubsetRxDecoder> = {
  fichero: (arr, { channel, lastTxBytes }) => {
    if (channel === 'ff03') {
      if (arr[0] === 0x01 && arr.length >= 2) {
        return {
          known: true,
          headline: `BLE credit granted: +${arr[1]} packet${arr[1] === 1 ? '' : 's'}`,
          detail: 'Printer RX buffer can accept more raster chunks on FF02.',
          family: 'fichero',
          tone: 'info',
        };
      }
      if (arr[0] === 0x02 && arr.length >= 3) {
        const mtu = arr[1] | (arr[2] << 8);
        return {
          known: true,
          headline: `BLE MTU negotiated: ${mtu} bytes`,
          detail: `Max payload per write chunk ≈ ${Math.max(1, mtu - 3)} bytes.`,
          family: 'fichero',
          tone: 'info',
        };
      }
    }

    // Unambiguous density-get response shape: <d> 0F 00 FF
    if (arr.length === 4 && arr[1] === 0x0f && arr[2] === 0x00 && arr[3] === 0xff) {
      return {
        known: true,
        headline: `Density register: ${arr[0]} (0–5)`,
        detail: `Raw 10 FF 11 reply (${formatHex(arr)})`,
        family: 'fichero',
        tone: 'ok',
      };
    }

    if (lastTxBytes && lastTxBytes.length >= 3 && lastTxBytes[0] === 0x10 && lastTxBytes[1] === 0xff) {
      const sub = lastTxBytes[2];
      if (sub === 0x50 && lastTxBytes[3] === 0xf1 && arr.length >= 2) {
        const val = (arr[0] << 8) | arr[1];
        const hint = val <= 100 ? `${val}% battery` : `${val} mV (≈ ${(val / 1000).toFixed(2)} V)`;
        return {
          known: true,
          headline: `Battery reply: ${hint}`,
          detail: `Raw 16-bit BE value ${val} (0x${formatHex(arr.slice(0, 2)).replace(' ', '')})`,
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0x20 && isMostlyPrintableAscii(arr)) {
        const label =
          lastTxBytes[3] === 0xf0 ? 'Model' :
          lastTxBytes[3] === 0xf1 ? 'Firmware' :
          lastTxBytes[3] === 0xf2 ? 'Serial' : 'Device info';
        return {
          known: true,
          headline: `${label}: "${formatAsciiPreview(arr).replace(/\\r|\\n/g, '').trim()}"`,
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0x70 && isMostlyPrintableAscii(arr)) {
        const rawText = formatAsciiPreview(arr).replace(/\\r|\\n/g, '').trim();
        const parts = rawText.split('|');
        const summary =
          parts.length >= 6
            ? `${parts[0]} · FW ${parts[3]} · SN ${parts[4]} · Batt ${parts[5]}%`
            : rawText;
        return {
          known: true,
          headline: `Info (70): ${summary}`,
          detail: `BLE ${parts[1] ?? '—'} · Classic ${parts[2] ?? '—'} · Raw: "${rawText}"`,
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0x11 && arr.length >= 1) {
        return {
          known: true,
          headline: `Density register: ${arr[0]} (0–5)`,
          detail: `Raw 10 FF 11 reply (${formatHex(arr)})`,
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0x13 && arr.length >= 2) {
        const mins = (arr[0] << 8) | arr[1];
        return {
          known: true,
          headline: `Auto shut-off: ${mins} min`,
          detail: `Raw 16-bit BE (${formatHex(arr.slice(0, 2))})`,
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0x40 && lastTxBytes.length === 3 && arr.length >= 1) {
        const b = arr[0];
        const faults = decodeBits(b, [
          [0x02, 'Cover open'],
          [0x04, 'Paper out'],
          [0x08, 'Low battery'],
          [0x10, 'Overheat'],
          [0x40, 'Thermal warn'],
        ]);
        return {
          known: true,
          headline: faults.length ? `Status (10 FF 40): ${faults.join(', ')}` : 'Status (10 FF 40): Ready / idle (0x00)',
          detail: `Bitmask 0x${b.toString(16).toUpperCase().padStart(2, '0')} (${formatHex(arr)})`,
          family: 'fichero',
          tone: faults.length ? 'warn' : 'ok',
        };
      }
      if (sub === 0xc0 && arr.length >= 2 && arr[0] === 0x00 && arr[1] === 0xff) {
        return {
          known: true,
          headline: 'Speed ACK — Accepted (00 FF)',
          detail: 'Reply to 10 FF C0 speed register write.',
          family: 'fichero',
          tone: 'ok',
        };
      }
      if (sub === 0xff && lastTxBytes.length >= 4 && arr.length >= 1) {
        const nn = lastTxBytes[3] & 0xff;
        const hi = nn >> 4;
        const lo = nn & 0x0f;
        const expected = ((hi | lo) << 4) | (hi & lo);
        const matches = arr[0] === expected;
        return {
          known: true,
          headline: `Diagnostic challenge reply: 0x${arr[0].toString(16).toUpperCase().padStart(2, '0')}${matches ? ' (verified)' : ''}`,
          detail: `Sent 0x${nn.toString(16).toUpperCase().padStart(2, '0')}, expected 0x${expected.toString(16).toUpperCase().padStart(2, '0')}`,
          family: 'fichero',
          tone: matches ? 'ok' : 'warn',
        };
      }
    }

    if (arr.includes(0xfb) && arr.length >= 2) {
      const notes: string[] = [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] === 0xfb && i + 1 < arr.length) {
          const code = arr[i + 1];
          const label =
            code === 0x00 ? 'Ready / normal' :
            code === 0x01 ? 'Printing / busy' :
            code === 0x02 ? 'Idle / step done' :
            code === 0x04 ? 'Cover open (check lid)' :
            code === 0x08 ? 'Paper out' :
            code === 0x10 ? 'Overheat' :
            code === 0x20 ? 'Low battery' :
            `code 0x${code.toString(16).toUpperCase().padStart(2, '0')}`;
          notes.push(`FB ${code.toString(16).toUpperCase().padStart(2, '0')}: ${label}`);
          i++;
        } else if (arr[i] === 0xaa) {
          notes.push('AA: Job / stop ACK');
        }
      }
      if (notes.length > 0) {
        const hasErr = arr.includes(0x04) || arr.includes(0x08) || arr.includes(0x10);
        return {
          known: true,
          headline: notes.join(' · '),
          detail: 'Interleaved AiYin / Fichero status frame.',
          family: 'fichero',
          tone: hasErr ? 'warn' : 'ok',
        };
      }
    }

    if (arr[0] === 0xaa) {
      return {
        known: true,
        headline: 'ACK — Command / stop accepted (0xAA)',
        detail: arr.length > 1 ? `Trailing bytes: ${formatHex(arr.slice(1))}` : undefined,
        family: 'fichero',
        tone: 'ok',
      };
    }

    if (arr[0] === 0xff && arr[1] === 0x10) {
      return {
        known: true,
        headline: 'Printer error: Discarding data (FF 10)',
        detail: 'RX buffer overrun or rejected stream (common on missing envelope or oversized packet).',
        family: 'fichero',
        tone: 'error',
      };
    }

    if (arr[0] === 0xff && arr.length >= 2) {
      const code = arr[1];
      if (code === 0x00) {
        return {
          known: true,
          headline: 'Status OK — No upload fault (FF 00)',
          detail: 'AiYinUploadErrorCode treats FF 00 as non-error (only FF nn with n != 0 is a fault).',
          family: 'fichero',
          tone: 'ok',
        };
      }
      // AiYinUploadErrorCode first-set-bit precedence: 01->Overheat, 02->Cover, 04->Paper, 08->Battery
      const meaning =
        (code & 0x01) !== 0 ? 'Overheat (bit 0)' :
        (code & 0x02) !== 0 ? 'Cover open (bit 1)' :
        (code & 0x04) !== 0 ? 'Paper out (bit 2)' :
        (code & 0x08) !== 0 ? 'Low battery (bit 3)' :
        `Vendor fault code 0x${code.toString(16).toUpperCase().padStart(2, '0')}`;
      return {
        known: true,
        headline: `Printer error: ${meaning}`,
        detail: `Raw FF fault frame (${formatHex(arr)})`,
        family: 'fichero',
        tone: 'error',
      };
    }

    const ascii = formatAsciiPreview(arr).replace(/\\r|\\n/g, '').trim();
    if (ascii === 'OK') {
      return { known: true, headline: 'ACK — "OK"', family: 'fichero', tone: 'ok' };
    }
    if (ascii === 'ER') {
      return { known: true, headline: 'Error — "ER" (out of range / rejected)', family: 'fichero', tone: 'error' };
    }
    return null;
  },

  escpos: (arr, { lastTxBytes }) => {
    if (arr.length === 1 && arr[0] === 0x11) {
      return { known: true, headline: 'XON — Resume sending (0x11)', family: 'escpos', tone: 'info' };
    }
    if (arr.length === 1 && arr[0] === 0x13) {
      return { known: true, headline: 'XOFF — Pause sending (0x13)', family: 'escpos', tone: 'warn' };
    }
    if (arr.length === 1 && lastTxBytes && lastTxBytes[0] === 0x10 && lastTxBytes[1] === 0x04) {
      const b = arr[0];
      const grp = lastTxBytes[2];
      const bitTable: Array<[number, string]> =
        grp === 2 ? [[0x04, 'Cover open'], [0x08, 'Feed button held'], [0x20, 'Paper end stop'], [0x40, 'Error']] :
        grp === 3 ? [[0x04, 'Recoverable error'], [0x08, 'Cutter error'], [0x20, 'Unrecoverable error'], [0x40, 'Auto-recoverable (head temp)']] :
        grp === 4 ? [[0x0c, 'Paper near end'], [0x60, 'Paper empty']] :
        [[0x04, 'Drawer kick high'], [0x08, 'Offline'], [0x20, 'Waiting feed'], [0x40, 'Feed button / error']];
      const bits = decodeBits(b, bitTable);
      return {
        known: true,
        headline: bits.length ? `DLE EOT ${grp}: ${bits.join(', ')}` : `DLE EOT ${grp}: Ready / OK`,
        detail: `Bitmask 0b${b.toString(2).padStart(8, '0')} (0x${b.toString(16).toUpperCase().padStart(2, '0')})`,
        family: 'escpos',
        tone: bits.length ? 'warn' : 'ok',
      };
    }
    if (arr.length === 1 && lastTxBytes && lastTxBytes[0] === 0x1b && lastTxBytes[1] === 0x76) {
      const paperOut = (arr[0] & 0x0c) !== 0;
      const nearEnd = (arr[0] & 0x03) !== 0;
      return {
        known: true,
        headline: paperOut ? 'Paper sensor: Roll empty' : nearEnd ? 'Paper sensor: Near end' : 'Paper sensor: Paper loaded',
        family: 'escpos',
        tone: paperOut ? 'error' : nearEnd ? 'warn' : 'ok',
      };
    }
    if (arr.length >= 2 && arr[0] === 0x5f && arr[arr.length - 1] === 0x00) {
      return {
        known: true,
        headline: `GS I string: "${formatAsciiPreview(arr.slice(1, -1))}"`,
        family: 'escpos',
        tone: 'info',
      };
    }
    return null;
  },

  phomemo: (arr) => {
    if (arr[0] === 0x1a && arr.length >= 3) {
      const sub = arr[1];
      const val = arr[2];
      if (sub === 0x04 || sub === 0x08) {
        return {
          known: true,
          headline: `Phomemo battery: ${val}%`,
          detail: `Raw 1A frame (${formatHex(arr)})`,
          family: 'phomemo',
          tone: val < 20 ? 'warn' : 'ok',
        };
      }
      return {
        known: true,
        headline: `Phomemo reply 1A ${sub.toString(16).toUpperCase().padStart(2, '0')}: val ${val}`,
        detail: `Raw bytes (${formatHex(arr)})`,
        family: 'phomemo',
        tone: 'info',
      };
    }
    if (arr[0] === 0x1f && arr[1] === 0x11) {
      return {
        known: true,
        headline: `Phomemo vendor frame (1F 11 ${arr.length > 2 ? arr[2].toString(16).toUpperCase().padStart(2, '0') : ''})`,
        detail: formatHex(arr),
        family: 'phomemo',
        tone: 'info',
      };
    }
    return null;
  },

  niimbot: (arr) => {
    if (arr.length >= 7 && arr[0] === 0x55 && arr[1] === 0x55 && arr[arr.length - 2] === 0xaa && arr[arr.length - 1] === 0xaa) {
      const cmd = arr[2];
      const len = arr[3];
      const payload = arr.slice(4, 4 + len);
      const label =
        cmd === 0x41 ? 'Heartbeat reply' :
        cmd === 0x49 ? 'Device info reply' :
        cmd === 0x02 ? 'Start print ACK' :
        cmd === 0xf4 ? 'End print ACK' :
        `Command 0x${cmd.toString(16).toUpperCase().padStart(2, '0')}`;
      return {
        known: true,
        headline: `Niimbot ${label}`,
        detail: `Payload (${len} B): ${formatHex(payload) || '—'}`,
        family: 'niimbot',
        tone: 'ok',
      };
    }
    return null;
  },

  'cat-printer': (arr) => {
    if (arr.length >= 8 && arr[0] === 0x51 && arr[1] === 0x78 && arr[arr.length - 1] === 0xff) {
      const cmd = arr[2];
      const len = arr[4] | (arr[5] << 8);
      const payload = arr.slice(6, 6 + len);
      if (cmd === 0xa3 && payload.length >= 1) {
        const flags = decodeBits(payload[0], [
          [0x01, 'No paper'],
          [0x02, 'Cover open'],
          [0x04, 'Overheat'],
          [0x08, 'Low battery'],
        ]);
        return {
          known: true,
          headline: flags.length ? `Cat Printer state: ${flags.join(', ')}` : 'Cat Printer state: Ready',
          detail: `Raw flags 0x${payload[0].toString(16).toUpperCase().padStart(2, '0')}`,
          family: 'cat-printer',
          tone: flags.length ? 'warn' : 'ok',
        };
      }
      return {
        known: true,
        headline: `Cat Printer frame 0x${cmd.toString(16).toUpperCase().padStart(2, '0')}`,
        detail: `Payload (${len} B): ${formatHex(payload) || '—'}`,
        family: 'cat-printer',
        tone: 'info',
      };
    }
    return null;
  },

  'tspl-cpcl': (arr, { lastTxBytes }) => {
    if (arr.length === 1 && lastTxBytes && lastTxBytes[0] === 0x1b && lastTxBytes[1] === 0x21 && lastTxBytes[2] === 0x3f) {
      const b = arr[0];
      const flags = decodeBits(b, [
        [0x01, 'Head opened'],
        [0x02, 'Paper jam'],
        [0x04, 'Out of paper'],
        [0x08, 'Out of ribbon'],
        [0x10, 'Pause'],
        [0x20, 'Printing'],
        [0x40, 'Cover opened'],
        [0x80, 'Other error'],
      ]);
      return {
        known: true,
        headline: flags.length ? `TSPL status: ${flags.join(', ')}` : 'TSPL status: Normal / ready',
        detail: `Bitmask 0x${b.toString(16).toUpperCase().padStart(2, '0')}`,
        family: 'tspl-cpcl',
        tone: flags.length ? 'warn' : 'ok',
      };
    }
    if (isMostlyPrintableAscii(arr) && arr.length >= 3) {
      const s = formatAsciiPreview(arr).replace(/\\r|\\n/g, '').trim();
      if (/^(TSC|TE|TTP|XP|RP|GPRINTER|M\d|V\d)/i.test(s)) {
        return {
          known: true,
          headline: `TSPL text reply: "${s}"`,
          family: 'tspl-cpcl',
          tone: 'info',
        };
      }
    }
    return null;
  },
};

function matchCommandExact(cmd: ProtocolCommand, bytes: readonly number[]): string | null {
  if (cmd.id === 'fichero-wakeup') {
    if (bytes.length >= 4 && bytes.every((b) => b === 0x00)) {
      return `Wakeup burst (${bytes.length} zero bytes)`;
    }
    return null;
  }
  if (cmd.id === 'escpos-text-line') {
    if (bytes.length >= 2 && bytes[bytes.length - 1] === 0x0a && isMostlyPrintableAscii(bytes.slice(0, -1))) {
      return `Text line: "${formatAsciiPreview(bytes.slice(0, -1))}" + LF`;
    }
    return null;
  }
  if (cmd.id === 'tspl-feed' || cmd.id === 'tspl-backfeed') {
    const ascii = formatAsciiPreview(bytes).replace(/\\r\\n$/, '');
    const prefix = cmd.id === 'tspl-feed' ? 'FEED ' : 'BACKFEED ';
    if (ascii.startsWith(prefix)) return `${cmd.name}: ${ascii}`;
    return null;
  }

  let idx = 0;
  const decodedParts: string[] = [];
  const paramMap = new Map(cmd.params.map((p) => [p.id, p]));
  for (const seg of cmd.segments) {
    if (seg.kind === 'fixed') {
      if (idx + seg.bytes.length > bytes.length) return null;
      for (let i = 0; i < seg.bytes.length; i++) {
        if (bytes[idx + i] !== seg.bytes[i]) return null;
      }
      idx += seg.bytes.length;
    } else {
      const spec = paramMap.get(seg.paramId);
      if (!spec) return null;
      if (spec.type === 'u8' || spec.type === 'enum') {
        if (idx >= bytes.length) return null;
        const v = bytes[idx++];
        const opt = spec.options?.find((o) => o.value === v);
        if (opt) decodedParts.push(`${spec.label}: ${opt.label}`);
        else if (spec.convertToMm) decodedParts.push(`${spec.label}: ${v} dots (≈ ${dotsToMmText(v)})`);
        else decodedParts.push(`${spec.label}: ${v} (0x${v.toString(16).toUpperCase().padStart(2, '0')})`);
      } else if (spec.type === 'u16le') {
        if (idx + 2 > bytes.length) return null;
        const v = bytes[idx] | (bytes[idx + 1] << 8);
        idx += 2;
        decodedParts.push(spec.convertToMm ? `${spec.label}: ${v} dots (≈ ${dotsToMmText(v)})` : `${spec.label}: ${v}`);
      } else if (spec.type === 'u16be') {
        if (idx + 2 > bytes.length) return null;
        const v = (bytes[idx] << 8) | bytes[idx + 1];
        idx += 2;
        decodedParts.push(`${spec.label}: ${v}`);
      } else {
        return null;
      }
    }
  }
  if (idx !== bytes.length) return null;
  return decodedParts.length > 0 ? decodedParts.join(' · ') : cmd.description;
}

function scoreSimilarity(input: readonly number[], target: readonly number[]): { score: number; reason: string } {
  if (input.length === 0 || target.length === 0) return { score: 0, reason: '' };
  let prefixMatches = 0;
  const minLen = Math.min(input.length, target.length);
  while (prefixMatches < minLen && input[prefixMatches] === target[prefixMatches]) {
    prefixMatches++;
  }
  let posMatches = 0;
  for (let i = 0; i < minLen; i++) {
    if (input[i] === target[i]) posMatches++;
  }
  const maxLen = Math.max(input.length, target.length);
  const lenScore = 1 - Math.abs(input.length - target.length) / maxLen;
  const prefixRatio = prefixMatches / Math.max(1, target.length);
  const posRatio = posMatches / maxLen;

  let weighted = prefixRatio * 0.55 + posRatio * 0.3 + lenScore * 0.15;
  if (prefixMatches >= 2) weighted = Math.max(weighted, 0.55 + prefixRatio * 0.35);
  if (prefixMatches === 1 && minLen >= 2 && Math.abs(input[1] - target[1]) <= 2 && [0x10, 0x1b, 0x1d, 0x1f].includes(input[0])) {
    weighted = Math.max(weighted, 0.48);
  }
  const pct = Math.min(96, Math.round(weighted * 100));
  const reason =
    prefixMatches >= 2
      ? `Shares ${prefixMatches}-byte prefix ${formatHex(input.slice(0, prefixMatches))}`
      : prefixMatches === 1
      ? `Same leading byte 0x${input[0].toString(16).toUpperCase().padStart(2, '0')} (${input.length}B vs ${target.length}B)`
      : `${posMatches}/${maxLen} bytes aligned`;
  return { score: pct, reason };
}

interface RxPattern {
  title: string;
  family: ProtocolFamily;
  patternHex: string;
  bytes: number[];
  reason: string;
}

const KNOWN_RX_PATTERNS: readonly RxPattern[] = [
  { title: 'Job Complete ACK', family: 'fichero', patternHex: 'AA', bytes: [0xaa], reason: 'Session stop acknowledged' },
  { title: 'ASCII OK ACK', family: 'fichero', patternHex: '4F 4B', bytes: [0x4f, 0x4b], reason: 'Text "OK" completion reply' },
  { title: 'Speed Set ACK', family: 'fichero', patternHex: '00 FF', bytes: [0x00, 0xff], reason: 'Reply to 10 FF C0 speed write' },
  { title: 'Upload Status OK', family: 'fichero', patternHex: 'FF 00', bytes: [0xff, 0x00], reason: 'AiYinUploadErrorCode non-error status' },
  { title: 'Density Register Reply', family: 'fichero', patternHex: '<d> 0F 00 FF', bytes: [0x03, 0x0f, 0x00, 0xff], reason: 'Reply to 10 FF 11 density query' },
  { title: 'Discard / Reject Error', family: 'fichero', patternHex: 'FF 10', bytes: [0xff, 0x10], reason: 'Printer discarding incoming stream' },
  { title: 'Status Frame (FB)', family: 'fichero', patternHex: 'FB <flags>', bytes: [0xfb, 0x00], reason: 'Interleaved AiYin status frame' },
  { title: 'Flow-Control Credit', family: 'fichero', patternHex: '01 <credit>', bytes: [0x01, 0x03], reason: 'FF03 BLE packet credit grant' },
  { title: 'Flow-Control MTU', family: 'fichero', patternHex: '02 <lo> <hi>', bytes: [0x02, 0xb9, 0x00], reason: 'FF03 BLE negotiated MTU' },
  { title: 'Paper Sensor Reply', family: 'escpos', patternHex: '0C', bytes: [0x0c], reason: 'Paper-end sensor active (ESC/POS)' },
  { title: 'DLE EOT Status Reply', family: 'escpos', patternHex: '12', bytes: [0x12], reason: 'Standard ESC/POS online status byte' },
  { title: 'Phomemo Status Frame', family: 'phomemo', patternHex: '1A 04 <pct>', bytes: [0x1a, 0x04, 0x50], reason: 'Phomemo battery/status packet' },
  { title: 'Niimbot Reply Header', family: 'niimbot', patternHex: '55 55 41', bytes: [0x55, 0x55, 0x41], reason: 'Niimbot response packet' },
  { title: 'Cat Printer State Reply', family: 'cat-printer', patternHex: '51 78 A3', bytes: [0x51, 0x78, 0xa3], reason: 'GB01/MX06 status report' },
];

export function findClosestMatches(
  bytes: readonly number[],
  direction: 'tx' | 'rx',
  preferredSubset?: ProtocolFamily
): ClosestMatchSuggestion[] {
  const results: ClosestMatchSuggestion[] = [];

  for (const cmd of PROTOCOL_COMMANDS) {
    const sig = assembleCommandBytes(cmd, getDefaultParamValues(cmd));
    const { score, reason } = scoreSimilarity(bytes, sig);
    if (score >= 42) {
      results.push({
        commandId: cmd.id,
        title: cmd.name,
        family: cmd.family,
        status: cmd.status,
        patternHex: cmd.patternHex,
        exampleBytes: sig,
        score,
        reason,
      });
    }
  }

  if (direction === 'rx') {
    for (const pat of KNOWN_RX_PATTERNS) {
      const { score, reason } = scoreSimilarity(bytes, pat.bytes);
      if (score >= 45) {
        results.push({
          title: `${pat.title} (RX)`,
          family: pat.family,
          status: pat.family === 'fichero' ? 'verified' : 'alt-device',
          patternHex: pat.patternHex,
          exampleBytes: pat.bytes,
          score,
          reason: `${pat.reason} · ${reason}`,
        });
      }
    }
  }

  const seen = new Set<string>();
  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (preferredSubset) {
        if (a.family === preferredSubset && b.family !== preferredSubset) return -1;
        if (b.family === preferredSubset && a.family !== preferredSubset) return 1;
      }
      if (a.family === 'fichero' && b.family !== 'fichero') return -1;
      if (b.family === 'fichero' && a.family !== 'fichero') return 1;
      return 0;
    })
    .filter((r) => {
      if (seen.has(r.title)) return false;
      seen.add(r.title);
      return true;
    })
    .slice(0, 3);
}

/**
 * Translate an incoming (RX) or outgoing (TX) printer frame using the chosen
 * Read subset first, then automatically checking all other device subsets.
 */
export function translatePrinterFrame(
  bytes: readonly number[] | Uint8Array,
  direction: 'tx' | 'rx',
  options?: {
    channel?: 'ff01' | 'ff02' | 'ff03' | 'bridge';
    lastTxBytes?: readonly number[] | null;
    readSubset?: ReadSubsetSelection;
  }
): TranslationResult {
  const arr = Array.from(bytes, (b) => b & 0xff);
  if (arr.length === 0) {
    return { known: false, headline: 'Empty frame', tone: 'unknown', closest: [] };
  }

  const readSubset: ReadSubsetSelection = options?.readSubset ?? 'auto';
  const ctx: RxDecodeContext = {
    channel: options?.channel,
    lastTxBytes: options?.lastTxBytes ? Array.from(options.lastTxBytes) : null,
  };

  // Ordered list of subsets to check: preferred first, then all others as fallback
  const allOrder: ProtocolFamily[] = ['fichero', 'escpos', 'phomemo', 'niimbot', 'cat-printer', 'tspl-cpcl'];
  const checkOrder: ProtocolFamily[] =
    readSubset === 'auto'
      ? allOrder
      : [readSubset, ...allOrder.filter((f) => f !== readSubset)];

  // --- RX decoding across ordered subsets ---
  if (direction === 'rx') {
    for (let i = 0; i < checkOrder.length; i++) {
      const fam = checkOrder[i];
      const hit = RX_DECODERS[fam](arr, ctx);
      if (hit) {
        const matchSource: TranslationResult['matchSource'] =
          readSubset === 'auto' ? 'auto' : i === 0 ? 'preferred' : 'fallback';
        return { ...hit, matchSource, closest: [] };
      }
    }

    // Generic printable ASCII fallback (model/version/serial/text reply)
    if (isMostlyPrintableAscii(arr) && arr.length >= 3) {
      const ascii = formatAsciiPreview(arr).replace(/\\r|\\n/g, '').trim();
      return {
        known: true,
        headline: `Text reply: "${ascii}"`,
        detail: 'Printable ASCII response from printer firmware.',
        family: readSubset === 'auto' ? 'fichero' : readSubset,
        matchSource: readSubset === 'auto' ? 'auto' : 'fallback',
        tone: 'info',
        closest: [],
      };
    }
  }

  // Hardware GS v 0 raster header / stream (1D 76 30 m xL xH yL yH [<bitmap>])
  if (arr.length >= 8 && arr[0] === 0x1d && arr[1] === 0x76 && arr[2] === 0x30) {
    const mode = arr[3];
    const wBytes = arr[4] | (arr[5] << 8);
    const height = arr[6] | (arr[7] << 8);
    const wDots = wBytes * 8;
    const expectedPayload = wBytes * height;
    const hasFullPayload = arr.length >= 8 + expectedPayload;
    const overHead = wBytes > MAX_WIDTH_BYTES;
    return {
      known: true,
      headline: overHead
        ? `UNSAFE Raster (GS v 0): ${wBytes} B (${wDots}d) > ${MAX_WIDTH_BYTES} B limit!`
        : wBytes === MAX_WIDTH_BYTES
        ? `Borderless Raster (GS v 0): ${wDots}×${height} dots (${wBytes} B/row)`
        : `Raster Image (GS v 0): ${wDots}×${height} dots (${wBytes} B/row)`,
      detail: overHead
        ? `Scale mode ${mode} · wBytes=${wBytes} (${wDots} dots) exceeds FICHERO_6181 max ${MAX_WIDTH_BYTES} B (${MAX_WIDTH_DOTS} dots) — causes FF03 credit lockup!`
        : `Mode ${mode} · ${wBytes} B × ${height} rows (≈ ${dotsToMmText(wDots)} × ${dotsToMmText(height)}) · ${
            hasFullPayload ? `complete ${expectedPayload.toLocaleString()} B bitmap` : `${arr.length - 8}/${expectedPayload.toLocaleString()} B header/slice`
          }`,
      family: 'fichero',
      matchSource: readSubset === 'auto' ? 'auto' : readSubset === 'fichero' ? 'preferred' : 'fallback',
      tone: overHead ? 'error' : 'ok',
      closest: [],
    };
  }

  // --- Exact TX command matching (preferred subset first, then other subsets) ---
  const orderedCmds =
    readSubset === 'auto'
      ? PROTOCOL_COMMANDS
      : [
          ...PROTOCOL_COMMANDS.filter((c) => c.family === readSubset),
          ...PROTOCOL_COMMANDS.filter((c) => c.family !== readSubset),
        ];

  for (const cmd of orderedCmds) {
    const matched = matchCommandExact(cmd, arr);
    if (matched) {
      const matchSource: TranslationResult['matchSource'] =
        readSubset === 'auto' ? 'auto' : cmd.family === readSubset ? 'preferred' : 'fallback';
      return {
        known: true,
        headline: direction === 'rx' ? `Echo/match: ${cmd.name}` : cmd.name,
        detail: matched,
        family: cmd.family,
        matchSource,
        tone: cmd.status === 'verified' ? 'ok' : cmd.status === 'experimental' ? 'warn' : 'info',
        closest: [],
      };
    }
  }

  // Composite Fichero envelope (00..00 10 FF FE 01 <inner> 10 FF FE 45)
  if (arr.length > 8 && arr[0] === 0x00) {
    let i = 0;
    while (i < arr.length && arr[i] === 0x00) i++;
    if (arr.slice(i, i + 4).every((b, idx) => b === [0x10, 0xff, 0xfe, 0x01][idx])) {
      const endIdx = arr.length - 4;
      const hasStop = endIdx > i + 4 && arr.slice(endIdx).every((b, idx) => b === [0x10, 0xff, 0xfe, 0x45][idx]);
      const inner = arr.slice(i + 4, hasStop ? endIdx : arr.length);
      const innerTr = translatePrinterFrame(inner, 'tx', { readSubset });
      return {
        known: innerTr.known,
        headline: `Wrapped session: ${innerTr.headline}`,
        detail: `Wakeup (${i}×00) → Enable (10 FF FE 01) → ${formatHex(inner)}${hasStop ? ' → Stop (10 FF FE 45)' : ''}`,
        family: innerTr.family ?? 'fichero',
        matchSource: innerTr.matchSource,
        tone: innerTr.tone,
        closest: innerTr.closest,
      };
    }
  }

  // Unknown: fuzzy search across active + all other subsets
  const closest = findClosestMatches(arr, direction, readSubset === 'auto' ? undefined : readSubset);
  const asciiFallback = isMostlyPrintableAscii(arr) ? ` (ASCII: "${formatAsciiPreview(arr)}")` : '';
  return {
    known: false,
    headline:
      direction === 'rx'
        ? `Unknown response (${arr.length} B)${asciiFallback}`
        : `Custom / unknown command (${arr.length} B)${asciiFallback}`,
    detail:
      closest.length > 0
        ? `Closest match: ${closest[0].title} (${FAMILY_LABEL[closest[0].family]}, ${closest[0].score}%)`
        : 'No close command signature in local subsets.',
    tone: 'unknown',
    closest,
  };
}
