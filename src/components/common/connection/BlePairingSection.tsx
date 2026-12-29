import React from 'react';
import {
  BluetoothConnected,
  BluetoothSearching,
  CheckCircle2,
  Loader2,
  Trash2,
} from 'lucide-react';
import { BLE_CONNECT_STEPS } from '../../../constants/machineConfig';
import type { BleConnectPhase, BleDeviceSummary } from '../../../utils/printerClient';

export interface BlePairingSectionProps {
  webBleConnected: boolean;
  blePhase: BleConnectPhase;
  bleDetail: string | null;
  bleError: string | null;
  bleDeviceName: string | null;
  fallbackModel: string | null;
  rememberedBleDevices: BleDeviceSummary[];
  onConnectWebBle?: (acceptAll?: boolean) => void;
  onReconnectWebBle?: (deviceId?: string) => void;
  onDisconnectWebBle?: () => void;
  onForgetWebBle?: (deviceId?: string) => void;
}

export const BlePairingSection: React.FC<BlePairingSectionProps> = ({
  webBleConnected,
  blePhase,
  bleDetail,
  bleError,
  bleDeviceName,
  fallbackModel,
  rememberedBleDevices,
  onConnectWebBle,
  onReconnectWebBle,
  onDisconnectWebBle,
  onForgetWebBle,
}) => {
  const bleBusy =
    blePhase === 'scanning' || blePhase === 'connecting' || blePhase === 'subscribing';
  const activeStepIdx = BLE_CONNECT_STEPS.findIndex((s) => s.id === blePhase);

  return (
    <div className="pt-2.5 border-t border-[#23262e] space-y-2.5">
      {webBleConnected ? (
        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BluetoothConnected className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-medium text-emerald-200 truncate">
                {bleDeviceName || fallbackModel || 'Printer connected'}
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

      {bleBusy && (
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          {BLE_CONNECT_STEPS.map((step, i) => {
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

      {bleError && !bleBusy && (
        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-snug">
          {bleError}
        </div>
      )}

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
  );
};
