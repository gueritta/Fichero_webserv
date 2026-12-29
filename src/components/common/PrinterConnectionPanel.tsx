import React from 'react';
import type { PrinterStatus } from '../../types/studio';
import type { BleConnectPhase, BleDeviceSummary } from '../../utils/printerClient';
import { BlePairingSection } from './connection/BlePairingSection';
import { BridgeUrlForm } from './connection/BridgeUrlForm';
import { DeviceBatteryCard } from './connection/DeviceBatteryCard';
import { TransportSwitcher } from './connection/TransportSwitcher';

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
  const isConnected = transportKind === 'webble' ? webBleConnected : status.connected;

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-xl bg-[#111214] border border-[#292c34] space-y-3">
        <TransportSwitcher
          transportKind={transportKind}
          webBleSupported={webBleSupported}
          isConnected={isConnected}
          onUseWebBle={onUseWebBle}
          onUseBridge={onUseBridge}
        />

        {transportKind === 'webble' && webBleSupported && (
          <BlePairingSection
            webBleConnected={webBleConnected}
            blePhase={blePhase}
            bleDetail={bleDetail}
            bleError={bleError}
            bleDeviceName={bleDeviceName}
            fallbackModel={status.model}
            rememberedBleDevices={rememberedBleDevices}
            onConnectWebBle={onConnectWebBle}
            onReconnectWebBle={onReconnectWebBle}
            onDisconnectWebBle={onDisconnectWebBle}
            onForgetWebBle={onForgetWebBle}
          />
        )}
      </div>

      <BridgeUrlForm bridgeUrl={status.bridgeUrl} onSaveBridgeUrl={onSaveBridgeUrl} />

      <DeviceBatteryCard
        status={status}
        onSaveThreshold={onSaveThreshold}
        onPollNow={onPollNow}
      />
    </div>
  );
};
