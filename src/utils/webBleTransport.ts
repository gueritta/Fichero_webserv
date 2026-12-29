/**
 * Web Bluetooth transport for the FICHERO_6181.
 *
 * The wire protocol is the one verified in `ble-web/index.html` + NOTES.md:
 *   service 0000ff00-…: ff01 notify (replies/ack), ff02 write (data),
 *                       ff03 notify (credit + MTU)
 *   wakeup 00 x12 | enable 10 FF FE 01 | GS v 0 raster | feed 1B 4A 50 |
 *   stop 10 FF FE 45 (ack = first byte 0xAA or "OK")
 *   credit-gated chunked writes (credit from ff03 01 xx, MTU from 02 lo hi)
 *
 * No GS v 0 header is expected in the bitmap passed to printPages — this class
 * builds it, like bridge.py does.
 */

import { KNOWN_PRINTER_PREFIXES } from '../constants/machineConfig';
import { DOTS_PER_MM, MAX_WIDTH_BYTES, MAX_WIDTH_DOTS } from '../types/studio';

export const WEB_BLE_ERROR = {
  NOT_SUPPORTED: 'Web Bluetooth is not available in this browser.',
  NOT_CONNECTED: 'No printer connected. Tap Connect to pick the FICHERO device.',
  NO_DEVICE: 'No FICHERO device was chosen.',
} as const;

const SERVICE = '0000ff00-0000-1000-8000-00805f9b34fb';
const FF01 = '0000ff01-0000-1000-8000-00805f9b34fb';
const FF02 = '0000ff02-0000-1000-8000-00805f9b34fb';
const FF03 = '0000ff03-0000-1000-8000-00805f9b34fb';
const CHUNK_MAX = 180;
const MTU_DEFAULT = 20;

export type BleConnectPhase =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'subscribing'
  | 'ready'
  | 'error';

export interface BleDeviceSummary {
  id: string;
  name: string;
  connected: boolean;
}

export interface BleConnectOptions {
  /** When true, bypass name/service filters and show every nearby BLE device. */
  acceptAll?: boolean;
  /** Optional callback fired as the browser scans, bonds/connects, and subscribes. */
  onPhase?: (phase: BleConnectPhase, detail?: string) => void;
}

export interface WebBlePrinterInfo {
  online: boolean;
  battery: number | null;
  model: string | null;
  version: string | null;
  serial: string | null;
}

export type WireChannel = 'ff01' | 'ff02' | 'ff03' | 'bridge';
export type WireDirection = 'tx' | 'rx';

export interface WirePacket {
  id: number;
  ts: number;
  direction: WireDirection;
  channel: WireChannel;
  bytes: number[];
  /** Optional concise note (e.g. raster summary or envelope marker). */
  note?: string;
}

const MAX_WIRE_LOG = 300;

// Minimal structural types for the Web Bluetooth API (not in default TS DOM lib).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyBluetooth = any;

const LAST_BLE_DEVICE_KEY = 'fichero_studio_last_ble_device_v1';

function saveLastBleDeviceMeta(id: string, name: string): void {
  try {
    localStorage.setItem(LAST_BLE_DEVICE_KEY, JSON.stringify({ id, name }));
  } catch {
    // ignore storage errors
  }
}

function loadLastBleDeviceMeta(): { id: string; name: string } | null {
  try {
    const raw = localStorage.getItem(LAST_BLE_DEVICE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: unknown; name?: unknown };
    if (typeof parsed.name === 'string' && parsed.name.trim()) {
      return { id: typeof parsed.id === 'string' ? parsed.id : '', name: parsed.name.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

function formatBleError(err: unknown): string {
  if (!err) return WEB_BLE_ERROR.NO_DEVICE;
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  if (name === 'NotFoundError' || /cancelled|canceled|no device/i.test(msg)) {
    return 'Selection cancelled. Turn on the printer and try again.';
  }
  if (name === 'SecurityError') {
    return 'Bluetooth permission was denied. Allow Bluetooth/Nearby Devices and retry.';
  }
  if (name === 'NotSupportedError') {
    return 'This device did not expose the thermal printer service (FF00).';
  }
  if (/gatt|disconnected|connection attempt failed|networkerror/i.test(msg)) {
    return 'Could not complete pairing/connection. Keep the printer awake and close any other printer app, then retry.';
  }
  return msg || WEB_BLE_ERROR.NO_DEVICE;
}

export class WebBleTransport {
  private device: AnyBluetooth = null;
  private server: AnyBluetooth = null;
  private writeChar: AnyBluetooth = null;
  private notify1: AnyBluetooth = null;
  private notify3: AnyBluetooth = null;

  private credit = 0;
  private creditStarvation = 0;
  private mtu: number = MTU_DEFAULT;
  private replyBuf: number[] = [];
  private waiters: Array<() => void> = [];
  private discarded = false;
  private connected = false;
  private printing = false;
  private feedAbort = false;
  private deviceName: string | null = null;
  private deviceId: string | null = null;
  private phase: BleConnectPhase = 'idle';
  private lastError: string | null = null;
  private onDisconnectListener: (() => void) | null = null;
  private stateListeners = new Set<() => void>();
  private wireLog: WirePacket[] = [];
  private wireSeq = 1;
  private wireListeners = new Set<(pkt: WirePacket) => void>();

  onStateChange(fn: () => void): () => void {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  onWirePacket(fn: (pkt: WirePacket) => void): () => void {
    this.wireListeners.add(fn);
    return () => {
      this.wireListeners.delete(fn);
    };
  }

  getWireLog(): WirePacket[] {
    return this.wireLog.slice();
  }

  clearWireLog(): void {
    this.wireLog = [];
  }

  private recordWire(
    direction: WireDirection,
    channel: WireChannel,
    bytes: readonly number[] | Uint8Array,
    note?: string
  ): WirePacket {
    const pkt: WirePacket = {
      id: this.wireSeq++,
      ts: Date.now(),
      direction,
      channel,
      bytes: Array.from(bytes, (b) => b & 0xff),
      note,
    };
    this.wireLog.push(pkt);
    if (this.wireLog.length > MAX_WIRE_LOG) {
      this.wireLog.splice(0, this.wireLog.length - MAX_WIRE_LOG);
    }
    this.wireListeners.forEach((fn) => {
      try {
        fn(pkt);
      } catch {
        // ignore listener errors
      }
    });
    return pkt;
  }

  private emitState(): void {
    this.stateListeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    });
  }

  private setPhase(phase: BleConnectPhase, error: string | null = null, onPhase?: BleConnectOptions['onPhase'], detail?: string): void {
    this.phase = phase;
    this.lastError = error;
    onPhase?.(phase, detail);
    this.emitState();
  }

  getPhase(): BleConnectPhase {
    return this.phase;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getConnectedDeviceName(): string | null {
    if (this.connected && this.deviceName) return this.deviceName;
    if (this.connected && this.device?.name) return String(this.device.name);
    return this.deviceName ?? loadLastBleDeviceMeta()?.name ?? null;
  }

  getConnectedDeviceId(): string | null {
    return this.deviceId ?? (this.device?.id ? String(this.device.id) : null);
  }

  isSupported(): boolean {
    if (typeof navigator !== 'undefined' && 'bluetooth' in navigator) return true;
    return this.hasNativeBridge();
  }

  hasBrowserBluetooth(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  /** Whether Chrome's persistent permitted-device list (`navigator.bluetooth.getDevices`) is available. */
  canListRemembered(): boolean {
    if (!this.hasBrowserBluetooth()) return false;
    const bt = (navigator as unknown as { bluetooth: AnyBluetooth }).bluetooth;
    return typeof bt?.getDevices === 'function';
  }

  /** Return printers already permitted in this browser (no prompt, no Android Settings needed on reconnect). */
  async getRememberedDevices(): Promise<BleDeviceSummary[]> {
    if (!this.canListRemembered()) {
      const n = this.native();
      if (n && typeof n.pairedNames === 'function') {
        try {
          const names = JSON.parse(String(n.pairedNames() || '[]')) as string[];
          if (Array.isArray(names) && names.length > 0) {
            return names.map((nm) => ({
              id: `native:${nm}`,
              name: String(nm),
              connected: this.connected && this.deviceName === String(nm),
            }));
          }
        } catch {
          // fall through to saved meta
        }
      }
      const saved = loadLastBleDeviceMeta();
      return saved ? [{ id: saved.id || 'last', name: saved.name, connected: this.connected }] : [];
    }
    try {
      const bt = (navigator as unknown as { bluetooth: AnyBluetooth }).bluetooth;
      const list: AnyBluetooth[] = await bt.getDevices();
      return list.map((d) => ({
        id: String(d.id || ''),
        name: String(d.name || 'BLE Printer'),
        connected: Boolean(d.gatt?.connected || (this.connected && this.deviceId && this.deviceId === String(d.id || ''))),
      }));
    } catch {
      return [];
    }
  }

  /** WebView Android : pont BLE natif injecté par l'APK (`window.AndroidBle`). */
  private native(): AnyBluetooth | null {
    const w = (typeof window !== 'undefined' ? window : null) as AnyBluetooth;
    return w && w.AndroidBle ? w.AndroidBle : null;
  }

  private hasNativeBridge(): boolean {
    const n = this.native();
    if (!n) return false;
    // le pont natif est là → Web Bluetooth « logique » disponible.
    // (isAvailable() peut être false si le Bluetooth système est éteint : on
    //  laisse le bouton actif et c'est connect() qui signalera l'erreur.)
    return typeof n.write === 'function';
  }

  isConnected(): boolean {
    return this.connected;
  }

  /** One-line bridge status for the UI (ccc writes, notifications, credit, mtu). */
  diag(): string {
    const n = this.native();
    if (n && typeof n.diag === 'function') {
      try {
        return `native: ${String(n.diag())}`;
      } catch {
        return 'native: diag unavailable';
      }
    }
    return `web: credit=${this.credit} mtu=${this.mtu}`;
  }

  /** Prompt the user to pick a nearby printer (works for unbonded BLE printers too), bond/connect, and subscribe. */
  async connect(options: BleConnectOptions = {}): Promise<BleDeviceSummary> {
    if (!this.isSupported()) {
      const err = new Error(WEB_BLE_ERROR.NOT_SUPPORTED);
      this.setPhase('error', err.message, options.onPhase);
      throw err;
    }

    // Chemin WebView Android : pont natif BluetoothGatt.
    if (!this.hasBrowserBluetooth() && this.hasNativeBridge()) {
      return this.connectNative(options.onPhase, options.acceptAll ?? true);
    }

    const showAll = options.acceptAll ?? true;
    const bt = (navigator as unknown as { bluetooth: AnyBluetooth }).bluetooth;
    this.setPhase(
      'scanning',
      null,
      options.onPhase,
      showAll
        ? 'Scanning all nearby Bluetooth devices (paired & unpaired)…'
        : 'Scanning for nearby thermal printers…'
    );

    let picked: AnyBluetooth;
    try {
      if (showAll) {
        // Show EVERY nearby paired and unpaired Bluetooth/BLE device so printers
        // that omit FF00 from their advertisement packet or use custom names appear.
        picked = await bt.requestDevice({
          acceptAllDevices: true,
          optionalServices: [SERVICE],
        });
      } else {
        picked = await bt.requestDevice({
          filters: [
            { services: [SERVICE] },
            ...KNOWN_PRINTER_PREFIXES.map((namePrefix) => ({ namePrefix })),
          ],
          optionalServices: [SERVICE],
        });
      }
    } catch (err) {
      const friendly = formatBleError(err);
      this.setPhase('error', friendly, options.onPhase, friendly);
      throw new Error(friendly);
    }

    return this.attachAndConnect(picked, options.onPhase);
  }

  /** One-tap reconnect to a previously permitted printer without opening the picker. */
  async reconnectRemembered(deviceId?: string, onPhase?: BleConnectOptions['onPhase']): Promise<BleDeviceSummary> {
    if (!this.hasBrowserBluetooth()) {
      if (this.hasNativeBridge()) {
        if (deviceId && deviceId.startsWith('native:')) {
          const name = deviceId.slice('native:'.length);
          const n = this.native();
          if (n && typeof n.connectByName === 'function') {
            return this.connectNativeByName(name, onPhase);
          }
        }
        return this.connectNative(onPhase, true);
      }
      throw new Error(WEB_BLE_ERROR.NOT_SUPPORTED);
    }
    if (!this.canListRemembered()) {
      // Fallback to picker when browser lacks getDevices()
      return this.connect({ onPhase });
    }
    const bt = (navigator as unknown as { bluetooth: AnyBluetooth }).bluetooth;
    const list: AnyBluetooth[] = await bt.getDevices();
    const target = deviceId
      ? list.find((d) => String(d.id || '') === deviceId)
      : list[0];
    if (!target) {
      return this.connect({ onPhase });
    }
    return this.attachAndConnect(target, onPhase);
  }

  /** Forget a previously permitted browser BLE device when supported. */
  async forgetDevice(deviceId?: string): Promise<void> {
    if (this.canListRemembered()) {
      try {
        const bt = (navigator as unknown as { bluetooth: AnyBluetooth }).bluetooth;
        const list: AnyBluetooth[] = await bt.getDevices();
        const target = deviceId
          ? list.find((d) => String(d.id || '') === deviceId)
          : this.device;
        if (target && typeof target.forget === 'function') {
          await target.forget();
        }
      } catch {
        // ignore if unsupported by browser
      }
    }
    try {
      const saved = loadLastBleDeviceMeta();
      if (!deviceId || (saved && saved.id === deviceId)) {
        localStorage.removeItem(LAST_BLE_DEVICE_KEY);
      }
    } catch {
      // ignore
    }
    if (!deviceId || this.deviceId === deviceId) {
      await this.disconnect();
      this.device = null;
      this.deviceId = null;
      this.deviceName = null;
      this.emitState();
    }
  }

  private async attachAndConnect(picked: AnyBluetooth, onPhase?: BleConnectOptions['onPhase']): Promise<BleDeviceSummary> {
    // Detach previous disconnect listener to avoid duplicates on reconnect
    if (this.device && this.onDisconnectListener) {
      try {
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnectListener);
      } catch {
        // ignore
      }
    }

    this.device = picked;
    this.deviceId = String(picked.id || '');
    this.deviceName = String(picked.name || 'Thermal Printer');
    saveLastBleDeviceMeta(this.deviceId, this.deviceName);

    this.onDisconnectListener = () => {
      this.connected = false;
      this.setPhase('idle', null);
    };
    this.device.addEventListener('gattserverdisconnected', this.onDisconnectListener);

    try {
      // First-time Android BLE bonding often drops the initial GATT attempt
      // right as the system pairing dialog completes; retry automatically so
      // once paired the printer auto-connects without another tap.
      this.setPhase('connecting', null, onPhase, `Pairing & connecting to ${this.deviceName}…`);
      const retryDelays = [0, 800, 1500];
      let lastConnectErr: unknown = null;
      for (let attempt = 0; attempt < retryDelays.length; attempt++) {
        try {
          if (retryDelays[attempt] > 0) {
            this.setPhase(
              'connecting',
              null,
              onPhase,
              `Auto-connecting to ${this.deviceName} (${attempt + 1}/${retryDelays.length})…`
            );
            await new Promise((r) => setTimeout(r, retryDelays[attempt]));
          }
          this.server = await this.device.gatt.connect();
          if (this.device.gatt.connected) {
            lastConnectErr = null;
            break;
          }
          throw new Error('GATT disconnected immediately after pairing');
        } catch (err) {
          lastConnectErr = err;
        }
      }
      if (lastConnectErr || !this.server) {
        throw lastConnectErr || new Error('GATT connect failed');
      }

      this.setPhase('subscribing', null, onPhase, 'Opening printer data channel…');
      let svc: AnyBluetooth;
      try {
        svc = await this.server.getPrimaryService(SERVICE);
      } catch {
        // Right after first-time Android pairing, service discovery can briefly race.
        await new Promise((r) => setTimeout(r, 350));
        if (!this.device.gatt.connected) {
          this.server = await this.device.gatt.connect();
        }
        svc = await this.server.getPrimaryService(SERVICE);
      }
      this.writeChar = await svc.getCharacteristic(FF02);
      this.notify1 = await svc.getCharacteristic(FF01);
      this.notify3 = await svc.getCharacteristic(FF03);

      this.credit = 0;
      this.mtu = MTU_DEFAULT;
      this.replyBuf = [];
      this.discarded = false;

      await this.notify1.startNotifications();
      await this.notify3.startNotifications();

      this.notify1.addEventListener('characteristicvaluechanged', (e: AnyBluetooth) => {
        const b = this.bytesOf(e.target.value);
        for (const x of b) this.replyBuf.push(x);
        this.recordWire('rx', 'ff01', b);
        this.ingestReport(b);
      });
      this.notify3.addEventListener('characteristicvaluechanged', (e: AnyBluetooth) => {
        const b = this.bytesOf(e.target.value);
        this.recordWire('rx', 'ff03', b);
        if (b[0] === 0x01) {
          this.credit += b[1] || 0;
          this.creditStarvation = 0;
          this.wakeWaiters();
        } else if (b[0] === 0x02 && b.length >= 3) {
          this.mtu = b[1] | (b[2] << 8);
          this.wakeWaiters();
        }
      });

      this.connected = true;
      this.setPhase('ready', null, onPhase, `Connected to ${this.deviceName}`);
      return { id: this.deviceId, name: this.deviceName, connected: true };
    } catch (err) {
      this.connected = false;
      const friendly = formatBleError(err);
      this.setPhase('error', friendly, onPhase, friendly);
      throw new Error(friendly);
    }
  }

  // ---- pont natif Android (WebView) ----------------------------------

  private async waitNativeReady(
    n: AnyBluetooth,
    onPhase?: BleConnectOptions['onPhase'],
    timeoutMs = 45000
  ): Promise<BleDeviceSummary> {
    const t0 = Date.now();
    while (!n.isReady()) {
      const errMsg = typeof n.error === 'function' ? String(n.error() || '') : '';
      // Abort immediately on terminal native errors instead of spinning until timeout
      if (
        errMsg &&
        !/^connect status \d+$/i.test(errMsg) &&
        !/^retry/i.test(errMsg)
      ) {
        this.setPhase('error', errMsg, onPhase, errMsg);
        throw new Error(errMsg);
      }
      if (Date.now() - t0 > timeoutMs) {
        const msg = errMsg || 'Timed out waiting for printer selection or pairing.';
        this.setPhase('error', msg, onPhase, msg);
        throw new Error(msg);
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    this.connected = true;
    this.deviceName =
      typeof n.deviceName === 'function'
        ? String(n.deviceName() || 'FICHERO Printer')
        : 'FICHERO Printer';
    this.deviceId = `native:${this.deviceName}`;
    saveLastBleDeviceMeta(this.deviceId, this.deviceName);
    this.replyBuf = [];
    this.discarded = false;
    this.setPhase('ready', null, onPhase, `Connected to ${this.deviceName}`);
    return { id: this.deviceId, name: this.deviceName, connected: true };
  }

  private async connectNativeByName(
    name: string,
    onPhase?: BleConnectOptions['onPhase']
  ): Promise<BleDeviceSummary> {
    const n = this.native()!;
    this.setPhase('connecting', null, onPhase, `Reconnecting to ${name}…`);
    this.bindNativeNotifications();
    const ok = n.connectByName(name);
    if (!ok) {
      const msg = n.error?.() || WEB_BLE_ERROR.NO_DEVICE;
      this.setPhase('error', msg, onPhase, msg);
      throw new Error(msg);
    }
    return this.waitNativeReady(n, onPhase, 20000);
  }

  private async connectNative(
    onPhase?: BleConnectOptions['onPhase'],
    acceptAll = true
  ): Promise<BleDeviceSummary> {
    const n = this.native()!;
    this.setPhase(
      'scanning',
      null,
      onPhase,
      acceptAll
        ? 'Scanning all nearby Bluetooth devices (paired & unpaired)…'
        : 'Scanning for nearby thermal printers…'
    );
    // Bind the notification handler BEFORE the connect: the printer sends its
    // ff03 credit/MTU frames as soon as we subscribe, and we must not miss them.
    this.bindNativeNotifications();
    if (typeof n.pickWithMode === 'function') {
      const ok = n.pickWithMode(acceptAll);
      if (!ok) {
        const msg = n.error?.() || WEB_BLE_ERROR.NO_DEVICE;
        this.setPhase('error', msg, onPhase, msg);
        throw new Error(msg);
      }
    } else if (typeof n.pick === 'function') {
      const ok = n.pick();
      if (!ok) {
        const msg = n.error?.() || WEB_BLE_ERROR.NO_DEVICE;
        this.setPhase('error', msg, onPhase, msg);
        throw new Error(msg);
      }
    }
    this.setPhase('connecting', null, onPhase, 'Choose device in Android picker to connect…');
    return this.waitNativeReady(n, onPhase, 45000);
  }

  private nativeBound = false;

  private bindNativeNotifications(): void {
    if (this.nativeBound) return;
    this.nativeBound = true;
    const w = window as unknown as { __ficheroBleNotify?: (uuid: string, hex: string) => void };
    w.__ficheroBleNotify = (uuid: string, hex: string) => {
      const bytes = hex.match(/../g)?.map((h) => parseInt(h, 16)) ?? [];
      const u = uuid.toLowerCase();
      // NB: the full UUID is `0000ff01-0000-1000-8000-00805f9b34fb` — it ENDS in
      // `34fb`, so match on the embedded short form, not the tail.
      if (u.includes('ff01')) {
        for (const x of bytes) this.replyBuf.push(x);
        this.recordWire('rx', 'ff01', bytes);
        this.ingestReport(bytes);
      } else if (u.includes('ff03')) {
        this.recordWire('rx', 'ff03', bytes);
        if (bytes[0] === 0x01) {
          this.credit += bytes[1] || 0;
          this.creditStarvation = 0;
          this.wakeWaiters();
        } else if (bytes[0] === 0x02 && bytes.length >= 3) {
          this.mtu = bytes[1] | (bytes[2] << 8);
          this.wakeWaiters();
        }
      }
    };
  }

  private nativeWrite(part: Uint8Array): { ok: boolean; error?: string } {
    const n = this.native();
    if (!n) return { ok: false, error: 'Android BLE bridge unavailable.' };
    if (typeof n.isConnected === 'function' && !n.isConnected()) {
      return { ok: false, error: 'BLE printer disconnected.' };
    }
    let hex = '';
    for (const b of part) hex += b.toString(16).padStart(2, '0');
    try {
      const ok = n.write(hex);
      if (ok === false) {
        const err = typeof n.error === 'function' ? String(n.error() || '') : '';
        return { ok: false, error: err || 'Native BLE write rejected.' };
      }
      const err = typeof n.error === 'function' ? String(n.error() || '') : '';
      if (err && /write failed|link lost/i.test(err)) {
        return { ok: false, error: err };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async disconnect(): Promise<void> {
    if (this.native() && !this.hasBrowserBluetooth()) {
      this.native()!.disconnect?.();
      this.connected = false;
      this.setPhase('idle', null);
      return;
    }
    try {
      if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    } catch {
      // ignore
    }
    this.connected = false;
    this.writeChar = null;
    this.notify1 = null;
    this.notify3 = null;
    this.setPhase('idle', null);
  }


  // ---- helpers ---------------------------------------------------------

  private bytesOf(value: AnyBluetooth): number[] {
    const dv: DataView = value;
    return Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
  }

  private wakeWaiters(): void {
    const ws = this.waiters.splice(0);
    for (const fn of ws) fn();
  }

  private async waitCredit(timeoutMs = 3000): Promise<boolean> {
    if (this.credit > 0) {
      this.credit--;
      return true;
    }
    return new Promise<boolean>((resolve) => {
      let done = false;
      const t = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, timeoutMs);
      this.waiters.push(() => {
        if (done) return;
        done = true;
        clearTimeout(t);
        if (this.credit > 0) {
          this.credit--;
          resolve(true);
        } else {
          resolve(false);
        }
      });
    });
  }

  /** A hung GATT write has no timeout of its own (see ble-web). */
  private writePart(part: Uint8Array, timeoutMs = 4000): Promise<void> {
    return Promise.race([
      this.writeChar.writeValueWithoutResponse(part),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }

  private async writeBytes(data: Uint8Array, useCredit = false, wireNote?: string): Promise<void> {
    if (useCredit && data.length > 64) {
      this.recordWire('tx', 'ff02', data.subarray(0, 16), wireNote ?? `Raster payload (${data.length.toLocaleString()} B, header shown)`);
    } else if (data.length > 0) {
      this.recordWire('tx', 'ff02', data, wireNote);
    }
    const size = Math.max(1, Math.min(this.mtu - 3, CHUNK_MAX));
    for (let i = 0; i < data.length; i += size) {
      if (this.discarded) throw new Error('Printer is discarding data (FF 10) — aborting.');
      if (useCredit) {
        const gotCredit = await this.waitCredit();
        if (gotCredit) {
          this.creditStarvation = 0;
        } else {
          this.creditStarvation++;
          if (this.creditStarvation >= 5) {
            throw new Error(
              'No flow-control credit from printer (5×3 s timeout) — check FF03 notifications or reconnect.'
            );
          }
        }
      }
      if (this.native() && !(typeof navigator !== 'undefined' && 'bluetooth' in navigator)) {
        const wr = this.nativeWrite(data.subarray(i, i + size));
        if (!wr.ok) throw new Error(wr.error || 'Native BLE write failed.');
      } else {
        await this.writePart(data.subarray(i, i + size));
      }
      if (i % (size * 20) === 0) await new Promise((r) => setTimeout(r, 5));
    }
  }

  /** Poll replyBuf until the printer's stop ack (0xAA / "OK") shows up. */
  private async waitAck(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.completionOk()) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return this.completionOk();
  }

  private ingestReport(data: number[]): void {
    for (let i = 0; i + 1 < data.length; i++) {
      if (data[i] === 0xff && data[i + 1] === 0x10) {
        this.discarded = true;
        break;
      }
    }
  }

  // ---- protocol --------------------------------------------------------

  private async query(cmd: number[], timeoutMs = 1200): Promise<number[]> {
    this.replyBuf = [];
    await this.writeBytes(new Uint8Array(cmd));
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.replyBuf.length > 0) break;
      await new Promise((r) => setTimeout(r, 30));
    }
    const out = this.replyBuf.slice();
    this.replyBuf = [];
    return out;
  }

  async readInfo(): Promise<WebBlePrinterInfo> {
    if (!this.isConnected()) return { online: false, battery: null, model: null, version: null, serial: null };
    // Never run status queries in the middle of a raster job: the 15 s poll would
    // interleave `10 FF 20 F0` bytes into the GS v 0 stream and corrupt the print.
    if (this.printing) return { online: true, battery: null, model: null, version: null, serial: null };
    try {
      const model = await this.query([0x10, 0xff, 0x20, 0xf0]);
      const version = await this.query([0x10, 0xff, 0x20, 0xf1]);
      const serial = await this.query([0x10, 0xff, 0x20, 0xf2]);
      const battery = await this.query([0x10, 0xff, 0x50, 0xf1]);
      return {
        online: true,
        model: this.ascii(model) || null,
        version: this.ascii(version) || null,
        serial: this.ascii(serial) || null,
        battery: battery.length >= 2 ? ((battery[0] << 8) | battery[1]) : null,
      };
    } catch {
      return { online: false, battery: null, model: null, version: null, serial: null };
    }
  }

  private ascii(bytes: number[]): string {
    return bytes.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '')).join('').trim();
  }

  /** pages: [base64(raw_bitmap), wBytes, height]; builds the GS v 0 header. */
  async printPages(
    pages: Array<[string, number, number]>,
    copies = 1,
    density?: number
  ): Promise<{ ok: boolean; pages: number; error: string }> {
    if (!this.isConnected()) return { ok: false, pages: 0, error: WEB_BLE_ERROR.NOT_CONNECTED };
    this.printing = true;
    try {
      const decoded = pages.map(([b64, w, h]) => ({
        bitmap: this.b64ToBytes(b64),
        wBytes: w,
        height: h,
      }));
      for (const p of decoded) {
        if (p.wBytes <= 0 || p.height <= 0) throw new Error('bad raster geometry');
        if (p.wBytes > MAX_WIDTH_BYTES) {
          throw new Error(
            `Refused raster width ${p.wBytes} B (${p.wBytes * 8} dots) — exceeds FICHERO_6181 max ${MAX_WIDTH_BYTES} B (${MAX_WIDTH_DOTS} dots)`
          );
        }
        if (p.bitmap.length < p.wBytes * p.height) throw new Error('raster is short');
      }

      let okAll = true;
      let errorFrameHex: string | null = null;
      const hwDensity =
        typeof density === 'number' && Number.isFinite(density)
          ? Math.max(0, Math.min(5, Math.round(density)))
          : null;

      for (let c = 0; c < Math.max(1, copies); c++) {
        for (const p of decoded) {
          const header = new Uint8Array([
            0x1d, 0x76, 0x30, 0x00,
            p.wBytes & 0xff, (p.wBytes >> 8) & 0xff,
            p.height & 0xff, (p.height >> 8) & 0xff,
          ]);
          const job = new Uint8Array(header.length + p.bitmap.length);
          job.set(header, 0);
          job.set(p.bitmap, header.length);

          this.discarded = false;
          this.replyBuf = [];
          // A finished job leaves unspent credit behind (the printer keeps granting
          // `01 03` while the raster drains). Carrying that into the next job lets the
          // whole raster fire with no pacing — reset the bookkeeping per job (bridge.py).
          this.credit = 0;
          this.creditStarvation = 0;
          await this.writeBytes(new Uint8Array(12));            // wakeup
          await new Promise((r) => setTimeout(r, 150));
          await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x01])); // enable
          await new Promise((r) => setTimeout(r, 150));
          await this.writeBytes(new Uint8Array([0x10, 0xff, 0x10, 0x03, 0x01])); // paper type: label
          await new Promise((r) => setTimeout(r, 50));
          if (hwDensity !== null) {
            await this.writeBytes(
              new Uint8Array([0x10, 0xff, 0x10, 0x00, hwDensity]),
              false,
              `Density D=${hwDensity}`
            );
            await new Promise((r) => setTimeout(r, 50));
          }
          await this.writeBytes(job, true);                      // credit-gated raster
          await new Promise((r) => setTimeout(r, 500));
          await this.writeBytes(new Uint8Array([0x1b, 0x4a, 0x50])); // feed
          await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x45])); // stop
          // bridge.py: wait up to 10 s for the `aa`/OK ack, retry stop once.
          let acked = await this.waitAck(10000);
          if (!acked) {
            if (this.replyBuf.length > 0 && this.replyBuf[0] === 0xff && !errorFrameHex) {
              errorFrameHex = this.replyBuf
                .slice(0, 6)
                .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
                .join(' ');
            }
            this.replyBuf = [];
            await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x45])); // stop again
            acked = await this.waitAck(8000);
          }

          if (!acked) {
            okAll = false;
            if (this.replyBuf.length > 0 && this.replyBuf[0] === 0xff && !errorFrameHex) {
              errorFrameHex = this.replyBuf
                .slice(0, 6)
                .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
                .join(' ');
            }
          }
          if (this.discarded) okAll = false;
        }
      }
      return {
        ok: okAll,
        pages: decoded.length * Math.max(1, copies),
        error: okAll
          ? ''
          : errorFrameHex
          ? `printer returned error frame (${errorFrameHex})`
          : 'printer did not ack (no AA/OK)',
      };
    } catch (e) {
      return { ok: false, pages: 0, error: e instanceof Error ? e.message : String(e) };
    } finally {
      this.printing = false;
    }
  }

  /** SDK filter (AiYinA4Device.stopPrintJobLuck.isFilter), matching the
   *  hardware-verified `ble-web` logic: a frame whose FIRST byte is 0xAA, or the
   *  text "OK". An FF head is an error frame, not success. Interleaved FB xx
   *  status frames (e.g. `fb 00 aa fb 02`) are tolerated by scanning for any AA. */
  private completionOk(): boolean {
    const b = this.replyBuf;
    if (b.length && (b[0] === 0xaa || b[0] === 0xff)) return b[0] === 0xaa;
    for (let i = 0; i + 1 < b.length; i++) if (b[i] === 0xaa) return true;
    for (let i = 0; i + 1 < b.length; i++) if (b[i] === 0x4f && b[i + 1] === 0x4b) return true;
    return false;
  }

  /** Signal an active roll feed / reverse operation to halt after the current step. */
  stopFeed(): void {
    this.feedAbort = true;
  }

  /**
   * Unroll (forward: ESC J n) or retract (reverse: ESC K n) the thermal paper roll.
   * Uses the full hardware-verified FICHERO session envelope:
   *   wakeup (00 x12) -> enable (10 FF FE 01) -> chunked ESC J/K -> stop (10 FF FE 45)
   * Without the enable/stop envelope, FICHERO_6181 ignores motor feed commands.
   */
  async feedRoll(
    direction: 'forward' | 'reverse',
    mm: number,
    onProgress?: (movedMm: number, totalMm: number) => void
  ): Promise<{ ok: boolean; movedMm: number; aborted: boolean; error: string }> {
    if (!this.isConnected()) {
      return { ok: false, movedMm: 0, aborted: false, error: WEB_BLE_ERROR.NOT_CONNECTED };
    }
    if (this.printing) {
      return { ok: false, movedMm: 0, aborted: false, error: 'Printer is busy with another operation.' };
    }
    const targetMm = Math.max(1, Math.round(mm));
    const totalDots = Math.max(1, Math.round(targetMm * DOTS_PER_MM));
    // 120 dots (~15 mm) per step avoids overflowing the RX buffer on long feeds
    // while keeping Stop very responsive.
    const MAX_STEP_DOTS = 120;
    const cmdByte = direction === 'forward' ? 0x4a : 0x4b; // ESC J (unroll) / ESC K (retract)

    this.printing = true;
    this.feedAbort = false;
    this.discarded = false;
    this.replyBuf = [];
    this.credit = 0;
    let sentDots = 0;
    let sessionOpened = false;

    try {
      // Exact verified wakeup + enable handshake matching printPages()
      await this.writeBytes(new Uint8Array(12));
      await new Promise((r) => setTimeout(r, 150));
      await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x01]));
      await new Promise((r) => setTimeout(r, 150));
      sessionOpened = true;

      while (sentDots < totalDots) {
        if (this.feedAbort) {
          const movedMm = Math.round((sentDots / DOTS_PER_MM) * 10) / 10;
          return { ok: true, movedMm, aborted: true, error: '' };
        }
        const step = Math.min(MAX_STEP_DOTS, totalDots - sentDots);
        await this.writeBytes(new Uint8Array([0x1b, cmdByte, step]));
        sentDots += step;
        const movedMm = Math.min(targetMm, Math.round((sentDots / DOTS_PER_MM) * 10) / 10);
        onProgress?.(movedMm, targetMm);
        if (sentDots < totalDots) {
          // Give the stepper motor time to advance & keep Stop responsive.
          await new Promise((r) => setTimeout(r, 80));
        }
      }

      if (this.discarded) {
        const movedMm = Math.round((sentDots / DOTS_PER_MM) * 10) / 10;
        return {
          ok: false,
          movedMm,
          aborted: false,
          error:
            direction === 'reverse'
              ? 'Printer firmware rejected retract (ESC K). Try shorter steps or check if firmware supports backfeed.'
              : 'Printer rejected feed command (FF 10).',
        };
      }

      return { ok: true, movedMm: targetMm, aborted: false, error: '' };
    } catch (e) {
      const movedMm = Math.round((sentDots / DOTS_PER_MM) * 10) / 10;
      return {
        ok: false,
        movedMm,
        aborted: this.feedAbort,
        error: e instanceof Error ? e.message : String(e),
      };
    } finally {
      if (sessionOpened) {
        try {
          await new Promise((r) => setTimeout(r, 120));
          await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x45]));
          await this.waitAck(2000);
        } catch {
          // ignore close errors on disconnect
        }
      }
      this.printing = false;
      this.feedAbort = false;
    }
  }

  /**
   * Send arbitrary raw bytes from the interactive terminal.
   * When `envelope` is true, wraps the payload in the Fichero BLE handshake:
   *   00×12 (150ms) -> 10 FF FE 01 (150ms) -> payload -> (120ms) -> 10 FF FE 45
   */
  async sendRawBytes(
    payload: Uint8Array,
    options?: { envelope?: boolean; note?: string; waitReplyMs?: number }
  ): Promise<{ ok: boolean; error: string }> {
    if (!this.isConnected()) {
      return { ok: false, error: WEB_BLE_ERROR.NOT_CONNECTED };
    }
    if (this.printing) {
      return { ok: false, error: 'Printer is busy with another operation.' };
    }
    if (payload.length >= 8 && payload[0] === 0x1d && payload[1] === 0x76 && payload[2] === 0x30) {
      const rawWBytes = payload[4] | (payload[5] << 8);
      if (rawWBytes > MAX_WIDTH_BYTES) {
        return {
          ok: false,
          error: `Refused raw GS v 0 width ${rawWBytes} B (${rawWBytes * 8} dots) — exceeds FICHERO_6181 max ${MAX_WIDTH_BYTES} B (${MAX_WIDTH_DOTS} dots)`,
        };
      }
    }
    const envelope = Boolean(options?.envelope);
    this.printing = true;
    this.discarded = false;
    this.replyBuf = [];
    let sessionOpened = false;
    try {
      if (envelope) {
        this.credit = 0;
        await this.writeBytes(new Uint8Array(12), false, 'Envelope wakeup (00 × 12)');
        await new Promise((r) => setTimeout(r, 150));
        await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x01]), false, 'Envelope enable');
        await new Promise((r) => setTimeout(r, 150));
        sessionOpened = true;
      }
      await this.writeBytes(payload, false, options?.note);
      if (options?.waitReplyMs && options.waitReplyMs > 0 && !envelope) {
        const deadline = Date.now() + options.waitReplyMs;
        while (Date.now() < deadline && this.replyBuf.length === 0) {
          await new Promise((r) => setTimeout(r, 40));
        }
      }
      return { ok: !this.discarded, error: this.discarded ? 'Printer responded FF 10 (discarding data).' : '' };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    } finally {
      if (sessionOpened) {
        try {
          await new Promise((r) => setTimeout(r, 120));
          await this.writeBytes(new Uint8Array([0x10, 0xff, 0xfe, 0x45]), false, 'Envelope stop');
          await this.waitAck(2000);
        } catch {
          // ignore close errors on disconnect
        }
      }
      this.printing = false;
    }
  }

  private b64ToBytes(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
}
