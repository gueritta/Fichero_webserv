/**
 * One printer client, two backends — picked by detectTransport().
 *
 *   webble  → WebBleTransport (browser talks BLE directly; phone / Chrome)
 *   bridge  → fichero-bridge/bridge.py over HTTP (desktop / LAN box)
 *
 * The Studio only talks to this module: getPrinterStatus(), sendPages(), cancel().
 */

import {
  WebBleTransport,
  type BleConnectOptions,
  type BleConnectPhase,
  type BleDeviceSummary,
  type WebBlePrinterInfo,
  type WireChannel,
  type WireDirection,
  type WirePacket,
} from './webBleTransport';
export type { BleConnectOptions, BleConnectPhase, BleDeviceSummary, WireChannel, WireDirection, WirePacket };
import {
  detectTransport,
  normalizeBridgeUrl,
  rememberTransport,
  type TransportChoice,
} from './transport';

export interface PrinterStatusInfo {
  online: boolean;
  battery: number | null;
  model: string | null;
  version: string | null;
  serial: string | null;
  density: number | null;
  speed: number | null;
  shutTimeMin: number | null;
  /** For the UI: which backend answered. */
  transport: 'webble' | 'bridge';
  lastError: string | null;
}

const EMPTY_STATUS: PrinterStatusInfo = {
  online: false,
  battery: null,
  model: null,
  version: null,
  serial: null,
  density: null,
  speed: null,
  shutTimeMin: null,
  transport: 'bridge',
  lastError: null,
};

export class PrinterClient {
  private webble = new WebBleTransport();
  private choice: TransportChoice | null = null;
  private feedAbortController: AbortController | null = null;

  /** Re-run platform detection (also called on boot). */
  async detect(): Promise<TransportChoice> {
    this.choice = await detectTransport();
    return this.choice;
  }

  getChoice(): TransportChoice | null {
    return this.choice;
  }

  getTransportKind(): 'webble' | 'bridge' {
    return this.choice?.kind ?? 'bridge';
  }

  /** Persist an explicit user choice (e.g. "use bridge" / "use Web Bluetooth"). */
  setChoice(kind: 'webble' | 'bridge', bridgeUrl?: string): TransportChoice {
    const url = normalizeBridgeUrl(bridgeUrl ?? this.choice?.bridgeUrl ?? '');
    this.choice = { kind, bridgeUrl: kind === 'bridge' ? url : '', reason: 'user preference' };
    rememberTransport(this.choice);
    return this.choice;
  }

  isWebBleSupported(): boolean {
    return this.webble.isSupported();
  }

  isWebBleConnected(): boolean {
    return this.webble.isConnected();
  }

  getWebBlePhase(): BleConnectPhase {
    return this.webble.getPhase();
  }

  getWebBleError(): string | null {
    return this.webble.getLastError();
  }

  getWebBleDeviceName(): string | null {
    return this.webble.getConnectedDeviceName();
  }

  getWebBleDeviceId(): string | null {
    return this.webble.getConnectedDeviceId();
  }

  canListRememberedBle(): boolean {
    return this.webble.canListRemembered();
  }

  onWebBleStateChange(fn: () => void): () => void {
    return this.webble.onStateChange(fn);
  }

  async getRememberedBleDevices(): Promise<BleDeviceSummary[]> {
    return this.webble.getRememberedDevices();
  }

  webbleDiag(): string {
    return this.webble.diag();
  }

  onWirePacket(fn: (pkt: WirePacket) => void): () => void {
    return this.webble.onWirePacket(fn);
  }

  getWireLog(): WirePacket[] {
    return this.webble.getWireLog();
  }

  clearWireLog(): void {
    this.webble.clearWireLog();
  }

  /** Send raw bytes over active BLE connection (or report cleanly when offline / bridge). */
  async sendRawBytes(
    payload: Uint8Array,
    options?: { envelope?: boolean; note?: string; waitReplyMs?: number }
  ): Promise<{ ok: boolean; error: string }> {
    if (!this.choice) await this.detect();
    if (this.choice?.kind === 'webble' || this.webble.isConnected()) {
      return this.webble.sendRawBytes(payload, options);
    }
    const base = normalizeBridgeUrl(this.choice?.bridgeUrl || '');
    if (!base) {
      return { ok: false, error: 'No printer connected. Connect via Bluetooth (or paste hex and tap Decode).' };
    }
    try {
      const hex = Array.from(payload, (b) => b.toString(16).padStart(2, '0')).join('');
      const resp = await fetch(`${base}/api/raw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hex, envelope: Boolean(options?.envelope) }),
      });
      if (!resp.ok) {
        if (resp.status === 404) {
          return { ok: false, error: 'HTTP bridge does not expose /api/raw (use direct Web Bluetooth to send raw bytes).' };
        }
        return { ok: false, error: `HTTP ${resp.status}` };
      }
      const data = await resp.json().catch(() => ({ ok: true }));
      return { ok: Boolean(data.ok ?? true), error: data.error ?? '' };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  /** Ask the browser to pick a printer, bond/connect, and subscribe (Web Bluetooth only). */
  async connectWebBle(options?: BleConnectOptions): Promise<BleDeviceSummary> {
    return this.webble.connect(options);
  }

  /** Reconnect to a previously permitted BLE printer without re-opening the device picker. */
  async reconnectWebBle(deviceId?: string, onPhase?: BleConnectOptions['onPhase']): Promise<BleDeviceSummary> {
    return this.webble.reconnectRemembered(deviceId, onPhase);
  }

  async forgetWebBle(deviceId?: string): Promise<void> {
    await this.webble.forgetDevice(deviceId);
  }

  async disconnectWebBle(): Promise<void> {
    await this.webble.disconnect();
  }

  /** Unified status for the UI pill. Pass `bridgeUrl` to override the stored choice. */
  async status(bridgeUrl?: string): Promise<PrinterStatusInfo> {
    if (!this.choice) await this.detect();
    if (this.choice?.kind === 'webble') {
      const info: WebBlePrinterInfo = await this.webble.readInfo();
      return {
        ...EMPTY_STATUS,
        ...info,
        transport: 'webble',
        lastError: info.online ? null : 'Printer not connected (tap Connect).',
      };
    }
    const base = normalizeBridgeUrl(bridgeUrl ?? this.choice?.bridgeUrl ?? '');
    if (!base) {
      return { ...EMPTY_STATUS, transport: 'bridge', lastError: 'No bridge URL configured.' };
    }
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 3000);
      const resp = await fetch(`${base}/api/printer`, { signal: ctl.signal });
      clearTimeout(t);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      return {
        online: Boolean(data.online),
        battery: typeof data.battery === 'number' ? data.battery : null,
        model: data.model ?? null,
        version: data.version ?? data.firmware ?? null,
        serial: data.serial ?? data.sn ?? null,
        density: typeof data.density === 'number' ? data.density : null,
        speed: typeof data.speed === 'number' ? data.speed : null,
        shutTimeMin: typeof data.shutTimeMin === 'number' ? data.shutTimeMin : null,
        transport: 'bridge',
        lastError: data.error ?? null,
      };
    } catch (e) {
      return {
        ...EMPTY_STATUS,
        transport: 'bridge',
        lastError: e instanceof Error ? e.message : 'Bridge unreachable',
      };
    }
  }

  /** Send raw 1-bit pages (base64 bitmap, wBytes, height) to whichever backend is active.
   *  `density` is the head burn level (0..5) for the bridge; omitted leaves the
   *  printer's register alone. Web Bluetooth has no density packet here. */
  async sendPages(
    pages: Array<[string, number, number]>,
    copies = 1,
    density?: number
  ): Promise<{ ok: boolean; pages: number; error: string }> {
    if (!this.choice) await this.detect();
    if (this.choice?.kind === 'webble') {
      return this.webble.printPages(pages, copies);
    }
    const base = normalizeBridgeUrl(this.choice?.bridgeUrl || '');
    if (!base) return { ok: false, pages: 0, error: 'No bridge URL configured.' };
    try {
      const resp = await fetch(`${base}/print-pages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages, copies, density }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      return {
        ok: Boolean(data.ok),
        pages: Number(data.pages) || 0,
        error: data.error ?? '',
      };
    } catch (e) {
      return { ok: false, pages: 0, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async cancel(): Promise<{ ok: boolean; error: string }> {
    if (!this.choice) await this.detect();
    if (this.choice?.kind === 'webble') {
      // Web Bluetooth has no cancel endpoint; the stop command is best-effort.
      return { ok: false, error: 'Cancel is not supported over Web Bluetooth.' };
    }
    const base = normalizeBridgeUrl(this.choice?.bridgeUrl || '');
    if (!base) return { ok: false, error: 'No bridge URL configured.' };
    try {
      const resp = await fetch(`${base}/api/cancel`, { method: 'POST' });
      const data = await resp.json();
      return { ok: Boolean(data.ok), error: data.error ?? '' };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  /** Stop any in-progress roll feed / reverse operation. */
  stopFeed(): void {
    this.webble.stopFeed();
    if (this.feedAbortController) {
      this.feedAbortController.abort();
      this.feedAbortController = null;
    }
  }

  /** Unroll ('forward') or reverse ('reverse') the paper roll by `mm` millimeters. */
  async feedRoll(
    direction: 'forward' | 'reverse',
    mm: number,
    onProgress?: (movedMm: number, totalMm: number) => void
  ): Promise<{ ok: boolean; movedMm: number; aborted: boolean; error: string }> {
    if (!this.choice) await this.detect();
    if (this.choice?.kind === 'webble') {
      return this.webble.feedRoll(direction, mm, onProgress);
    }
    const base = normalizeBridgeUrl(this.choice?.bridgeUrl || '');
    if (!base) {
      return { ok: false, movedMm: 0, aborted: false, error: 'No bridge URL configured.' };
    }
    const ctl = new AbortController();
    this.feedAbortController = ctl;
    try {
      const resp = await fetch(`${base}/api/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction, mm }),
        signal: ctl.signal,
      });
      if (!resp.ok) {
        if (resp.status === 404) {
          throw new Error('Bridge does not expose /api/feed endpoint.');
        }
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = await resp.json().catch(() => ({ ok: true }));
      const movedMm = typeof data.movedMm === 'number' ? data.movedMm : mm;
      onProgress?.(movedMm, mm);
      return { ok: Boolean(data.ok ?? true), movedMm, aborted: false, error: data.error ?? '' };
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        return { ok: true, movedMm: 0, aborted: true, error: '' };
      }
      return { ok: false, movedMm: 0, aborted: false, error: e instanceof Error ? e.message : String(e) };
    } finally {
      if (this.feedAbortController === ctl) this.feedAbortController = null;
    }
  }
}

/** Shared instance. */
export const printerClient = new PrinterClient();

/** Head widths (dots) the bridge knows for this firmware family, from `GET /head-widths`.
 *  Returns null when the bridge is offline / Web Bluetooth / the endpoint is missing —
 *  the Studio then simply keeps the manual width field. */
export interface HeadWidths {
  default: number;
  widths: Record<string, string>;
}

export async function fetchHeadWidths(): Promise<HeadWidths | null> {
  if (!printerClient.getChoice()) await printerClient.detect();
  if (printerClient.getTransportKind() !== 'bridge') return null;
  const base = normalizeBridgeUrl(printerClient.getChoice()?.bridgeUrl || '');
  if (!base) return null;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const resp = await fetch(`${base}/head-widths`, { signal: ctl.signal });
    clearTimeout(t);
    if (!resp.ok) return null;
    const data = (await resp.json()) as HeadWidths;
    if (!data || typeof data.default !== 'number' || !data.widths) return null;
    return data;
  } catch {
    return null;
  }
}

