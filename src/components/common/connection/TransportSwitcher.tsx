import React from 'react';
import { Bluetooth, Wifi } from 'lucide-react';

export interface TransportSwitcherProps {
  transportKind: 'webble' | 'bridge';
  webBleSupported: boolean;
  isConnected: boolean;
  onUseWebBle?: () => void;
  onUseBridge?: () => void;
}

export const TransportSwitcher: React.FC<TransportSwitcherProps> = ({
  transportKind,
  webBleSupported,
  isConnected,
  onUseWebBle,
  onUseBridge,
}) => {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[#eceef2] flex items-center gap-1.5">
          {transportKind === 'webble' ? (
            <Bluetooth
              className={`w-3.5 h-3.5 ${isConnected ? 'text-emerald-400' : 'text-[#8e96a6]'}`}
            />
          ) : (
            <Wifi
              className={`w-3.5 h-3.5 ${isConnected ? 'text-emerald-400' : 'text-[#8e96a6]'}`}
            />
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
    </>
  );
};
