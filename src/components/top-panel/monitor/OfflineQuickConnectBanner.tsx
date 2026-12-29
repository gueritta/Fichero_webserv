import React from 'react';
import { Bluetooth, BluetoothSearching, Loader2, Wifi } from 'lucide-react';
import type { BleDeviceSummary } from '../../../utils/printerClient';

export interface OfflineQuickConnectBannerProps {
  transportKind: 'webble' | 'bridge';
  webBleSupported: boolean;
  bleBusy: boolean;
  bleDetail: string | null;
  bleError: string | null;
  rememberedBleDevices: BleDeviceSummary[];
  onConnectWebBle: (acceptAll?: boolean) => void;
  onReconnectWebBle: (deviceId?: string) => void;
  onOpenLinkTab: () => void;
}

export const OfflineQuickConnectBanner: React.FC<OfflineQuickConnectBannerProps> = ({
  transportKind,
  webBleSupported,
  bleBusy,
  bleDetail,
  bleError,
  rememberedBleDevices,
  onConnectWebBle,
  onReconnectWebBle,
  onOpenLinkTab,
}) => {
  return (
    <div className="p-3 sm:px-4 rounded-xl bg-[#16181f] border border-[#2c303b] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[#e85d2a]/15 border border-[#e85d2a]/35 flex items-center justify-center shrink-0">
          {transportKind === 'webble' ? (
            <Bluetooth className="w-4 h-4 text-[#e85d2a]" />
          ) : (
            <Wifi className="w-4 h-4 text-[#e85d2a]" />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-[#eceef2] truncate">
            No printer connected
          </div>
          <div className="text-[11px] text-[#8e96a6] truncate">
            {bleError && !bleBusy
              ? bleError
              : transportKind === 'webble'
              ? 'Scan all paired & unpaired Bluetooth devices — pick yours to auto-pair and connect.'
              : 'Configure your WiFi / HTTP bridge URL or switch to Web Bluetooth.'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {transportKind === 'webble' && webBleSupported && (
          <>
            <button
              type="button"
              onClick={() => onConnectWebBle(true)}
              disabled={bleBusy}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] disabled:opacity-60 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {bleBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{bleDetail || 'Pairing…'}</span>
                </>
              ) : (
                <>
                  <BluetoothSearching className="w-3.5 h-3.5" />
                  <span>Scan All Devices</span>
                </>
              )}
            </button>
            {rememberedBleDevices.length > 0 && !bleBusy && (
              <button
                type="button"
                onClick={() => onReconnectWebBle(rememberedBleDevices[0].id)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#eceef2] text-[11.5px] font-medium inline-flex items-center gap-1.5"
              >
                <Bluetooth className="w-3.5 h-3.5 text-[#e85d2a]" />
                <span className="truncate max-w-[140px]">{rememberedBleDevices[0].name}</span>
              </button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={onOpenLinkTab}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#cfd4de] hover:text-white text-[11.5px] font-medium"
        >
          Network Settings
        </button>
      </div>
    </div>
  );
};
