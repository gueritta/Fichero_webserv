import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  BluetoothSearching,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { PrinterStatus } from '../../types/studio';
import type { BleConnectPhase, BleDeviceSummary } from '../../utils/printerClient';

export interface PrinterConnectionPanelProps {
  status: PrinterStatus;
  onSaveBridgeUrl: (url: string) => void;
  onSaveThreshold: (pct: number) => void;
  onPollNow: () => void;
  transportKind?: 'webble' | 'bridge';
  webBleSupported?: boolean;
  webBleConnected?: boolean;
  blePhase?: BleConnectPhase;
  bleDetail?: string | null;
  bleError?: string | null;
  bleDeviceName?: string | null;
  rememberedBleDevices?: BleDeviceSummary[];
  onConnectWebBle?: (acceptAll?: boolean) => void;
  onReconnectWebBle?: (deviceId?: string) => void;
  onDisconnectWebBle?: () => void;
  onForgetWebBle?: (deviceId?: string) => void;
  onUseWebBle?: () => void;
  onUseBridge?: () => void;
}

const BLE_STEPS: Array<{ id: BleConnectPhase; label: string }> = [
  { id: 'scanning', label: 'Find printer' },
  { id: 'connecting', label: 'Pair & link' },
  { id: 'subscribing', label: 'Ready channel' },
];

export const PrinterConnectionPanel: React.FC<PrinterConnectionPanelProps> = ({
  status,
  onSaveBridgeUrl,
  onSaveThreshold,
  onPollNow,
  transportKind = 'bridge',
  webBleSupported = false,
  webBleConnected = false,
  blePhase = 'idle',
  bleDetail = null,
  bleError = null,
  bleDeviceName = null,
  rememberedBleDevices = [],
  onConnectWebBle,
  onReconnectWebBle,
  onDisconnectWebBle,
  onForgetWebBle,
  onUseWebBle,
  onUseBridge,
}) => {
  const [urlDraft, setUrlDraft] = useState(status.bridgeUrl);

  useEffect(() => {
    setUrlDraft(status.bridgeUrl);
  }, [status.bridgeUrl]);

  const bleBusy = blePhase === 'scanning' || blePhase === 'connecting' || blePhase === 'subscribing';
  const activeStepIdx = BLE_STEPS.findIndex((s) => s.id === blePhase);

  const hist = status.batteryHistory;
  const sparkPath =
    hist.length > 1
      ? hist
          .map((p, i) => {
            const x = (i / (hist.length - 1)) * 220;
            const y = 44 - (Math.max(0, Math.min(100, p.pct)) / 100) * 38;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-xl bg-[#111214] border border-[#292c34] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-medium text-[#eceef2] flex items-center gap-1.5">
            {transportKind === 'webble' ? (
              <Bluetooth className={`w-3.5 h-3.5 ${webBleConnected ? 'text-emerald-400' : 'text-[#8e96a6]'}`} />
            ) : (
              <Wifi className={`w-3.5 h-3.5 ${status.connected ? 'text-emerald-400' : 'text-[#8e96a6]'}`} />
            )}
            Transport Mode
          </span>
          <span className="text-[11px] font-mono text-[#c5cbd6]">
            {transportKind === 'webble' ? 'Web Bluetooth' : 'HTTP / WiFi bridge'}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onUseWebBle}
            disabled={!webBleSupported}
            className={`flex-1 px-2.5 py-2 rounded-lg text-[11.5px] font-medium transition-colors ${
              transportKind === 'webble'
                ? 'bg-[#e85d2a] text-white'
                : 'bg-[#262932] text-[#eceef2] hover:bg-[#323642]'
            } disabled:opacity-40`}
          >
            Web Bluetooth
          </button>
          <button
            type="button"
            onClick={onUseBridge}
            className={`flex-1 px-2.5 py-2 rounded-lg text-[11.5px] font-medium transition-colors ${
              transportKind === 'bridge'
                ? 'bg-[#e85d2a] text-white'
                : 'bg-[#262932] text-[#eceef2] hover:bg-[#323642]'
            }`}
          >
            HTTP / WiFi bridge
          </button>
        </div>

        {!webBleSupported && (
          <p className="text-[10.5px] text-[#7f8796]">
            This browser has no Web Bluetooth (use Chrome on Android/desktop, or the HTTP bridge).
          </p>
        )}

        {transportKind === 'webble' && webBleSupported && (
          <div className="pt-2.5 border-t border-[#23262e] space-y-2.5">
            {/* Connected banner */}
            {webBleConnected ? (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BluetoothConnected className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-emerald-200 truncate">
                      {bleDeviceName || status.model || 'Printer connected'}
                    </div>
                    <div className="text-[10px] text-emerald-300/80">Ready to print directly over BLE</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onConnectWebBle?.(true)}
                    disabled={bleBusy}
                    className="px-2 py-1 rounded-md bg-[#262932] hover:bg-[#323642] text-[10.5px] text-[#eceef2] disabled:opacity-50"
                  >
                    Switch
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectWebBle}
                    className="px-2 py-1 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-[10.5px] text-red-200"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onConnectWebBle?.(true)}
                  disabled={bleBusy}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] disabled:opacity-60 text-[12px] font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                >
                  {bleBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{bleDetail || 'Pairing & auto-connecting…'}</span>
                    </>
                  ) : (
                    <>
                      <BluetoothSearching className="w-4 h-4" />
                      <span>Scan All Nearby Devices</span>
                    </>
                  )}
                </button>
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="text-[#8e96a6]">
                    Lists paired &amp; unpaired Bluetooth devices — pick yours to pair and auto-connect.
                  </span>
                  <button
                    type="button"
                    disabled={bleBusy}
                    onClick={() => onConnectWebBle?.(false)}
                    className="text-[#c5cbd6] hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    Printers only
                  </button>
                </div>
              </div>
            )}

            {/* Live step progress during scan / bond / channel setup */}
            {bleBusy && (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {BLE_STEPS.map((step, i) => {
                  const done = activeStepIdx > i;
                  const active = activeStepIdx === i;
                  return (
                    <div
                      key={step.id}
                      className={`px-2 py-1.5 rounded-md border text-[10px] font-medium flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#e85d2a]/15 border-[#e85d2a]/50 text-white'
                          : done
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-[#17191f] border-[#262932] text-[#6f7787]'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : active ? (
                        <Loader2 className="w-3 h-3 animate-spin shrink-0 text-[#e85d2a]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Actionable error */}
            {bleError && !bleBusy && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-snug">
                {bleError}
              </div>
            )}

            {/* Remembered printers for instant 1-tap reconnect */}
            {rememberedBleDevices.length > 0 && !webBleConnected && (
              <div className="space-y-1.5 pt-1.5 border-t border-[#23262e]">
                <div className="text-[10px] uppercase tracking-wider text-[#7f8796]">
                  Saved printers (1-tap reconnect)
                </div>
                <div className="space-y-1">
                  {rememberedBleDevices.map((dev) => (
                    <div
                      key={dev.id || dev.name}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#17191f] border border-[#262932]"
                    >
                      <span className="text-[11.5px] font-mono text-[#eceef2] truncate">{dev.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={bleBusy}
                          onClick={() => onReconnectWebBle?.(dev.id)}
                          className="px-2.5 py-1 rounded-md bg-[#262932] hover:bg-[#e85d2a] text-[10.5px] font-medium text-white transition-colors disabled:opacity-50"
                        >
                          Connect
                        </button>
                        {onForgetWebBle && (
                          <button
                            type="button"
                            disabled={bleBusy}
                            title="Forget saved printer"
                            aria-label={`Forget ${dev.name}`}
                            onClick={() => onForgetWebBle(dev.id)}
                            className="p-1 rounded-md text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#262932] disabled:opacity-40"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] text-[#98a0ae] block">Local WiFi / HTTP bridge URL</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="http://127.0.0.1:8096"
            className="studio-input font-mono text-[11px]"
          />
          <button
            type="button"
            onClick={() => onSaveBridgeUrl(urlDraft.trim())}
            className="px-3 py-1.5 rounded-md bg-[#262932] hover:bg-[#323642] text-[12px] text-[#eceef2] whitespace-nowrap shrink-0"
          >
            Save
          </button>
        </div>
        <p className="text-[11px] text-[#7f8796]">
          Polls <span className="font-mono">/api/printer</span> for battery, firmware, serial, and print dispatch.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 pt-3 border-t border-[#292c34] text-[12px]">
        <div>
          <div className="text-[10px] text-[#7f8796]">Model</div>
          <div className="font-mono text-[#eceef2]">{status.model || '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#7f8796]">Firmware</div>
          <div className="font-mono text-[#eceef2]">{status.firmware || '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#7f8796]">Serial</div>
          <div className="font-mono text-[#eceef2]">{status.serial || '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#7f8796]">Battery</div>
          <div className="font-mono tabular-nums text-[#eceef2]">
            {status.batteryPct !== null ? `${status.batteryPct}%` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#7f8796]">Device density / speed</div>
          <div className="font-mono tabular-nums text-[#eceef2]">
            {status.density ?? '—'} / {status.speed ?? '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#7f8796]">Auto shut-off</div>
          <div className="font-mono tabular-nums text-[#eceef2]">
            {status.shutTimeMin !== null ? `${status.shutTimeMin} min` : '—'}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 pt-3 border-t border-[#292c34]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#98a0ae]">Low-battery pre-print warning</span>
          <span className="font-mono tabular-nums text-[#eceef2]">{status.lowBatteryThreshold}%</span>
        </div>
        <input
          type="range"
          min={5}
          max={50}
          step={5}
          value={status.lowBatteryThreshold}
          onChange={(e) => onSaveThreshold(Number(e.target.value))}
          className="w-full studio-slider"
        />
      </div>

      <div className="pt-3 border-t border-[#292c34]">
        <div className="flex items-center justify-between text-[11px] text-[#98a0ae] mb-1.5">
          <span>Session battery history</span>
          <span className="font-mono tabular-nums">{hist.length} samples</span>
        </div>
        <div className="h-[52px] rounded-md bg-[#111214] border border-[#292c34] flex items-center justify-center">
          {sparkPath ? (
            <svg viewBox="0 0 220 48" className="w-full h-full px-2">
              <path d={sparkPath} fill="none" stroke="#e85d2a" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className="text-[11px] text-[#7f8796]">No bridge samples recorded yet</span>
          )}
        </div>
      </div>

      {status.lastError && (
        <p className="text-[11px] text-[#e8a47f] font-mono break-all">
          Last response: {status.lastError}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onPollNow}
          className="px-3 py-1.5 rounded-md bg-[#262932] hover:bg-[#323642] text-[12px] text-[#eceef2] flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Poll status
        </button>
      </div>
    </div>
  );
};
