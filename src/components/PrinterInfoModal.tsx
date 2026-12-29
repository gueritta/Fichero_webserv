import React from 'react';
import { Settings, X } from 'lucide-react';
import type { PrinterStatus } from '../types/studio';
import type { BleConnectPhase, BleDeviceSummary } from '../utils/printerClient';
import { PrinterConnectionPanel } from './common/PrinterConnectionPanel';

interface PrinterInfoModalProps {
  open: boolean;
  status: PrinterStatus;
  onClose: () => void;
  onSaveBridgeUrl: (url: string) => void;
  onSaveThreshold: (pct: number) => void;
  onPollNow: () => void;
  /** Which backend the auto-detect picked (webble = phone, bridge = LAN box). */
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
  onOpenSettings?: () => void;
}

export const PrinterInfoModal: React.FC<PrinterInfoModalProps> = ({
  open,
  status,
  onClose,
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
  onOpenSettings,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printer Connection"
      className="fixed inset-0 z-[60] w-screen h-[100dvh] flex flex-col bg-[#141519] text-[#d5d9e2] overflow-hidden pb-safe"
    >
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#292c34] bg-[#141519]">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[#eceef2]">Printer Connection</h2>
          <p className="text-[11.5px] text-[#98a0ae] truncate">
            {status.connected
              ? transportKind === 'webble'
                ? `Connected over Web Bluetooth (${bleDeviceName || status.model || 'printer'})`
                : 'Connected to hardware bridge'
              : 'Offline · local PNG / GS v 0 export ready'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              aria-label="Open software settings"
              title="Software Settings (incl. Debug Mode)"
              className="min-h-[36px] px-2.5 rounded-lg text-[#98a0ae] hover:text-white hover:bg-[#262932] border border-transparent hover:border-[#343844] flex items-center gap-1.5 text-[12px] font-medium transition-colors"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close printer connection"
            title="Close (Esc)"
            className="min-h-[36px] px-2.5 rounded-lg text-[#c5cbd6] hover:text-white hover:bg-[#262932] border border-transparent hover:border-[#343844] flex items-center gap-1.5 text-[12px] font-medium transition-colors"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="w-full max-w-2xl mx-auto p-5 sm:p-8">
          <PrinterConnectionPanel
            status={status}
            onSaveBridgeUrl={onSaveBridgeUrl}
            onSaveThreshold={onSaveThreshold}
            onPollNow={onPollNow}
            transportKind={transportKind}
            webBleSupported={webBleSupported}
            webBleConnected={webBleConnected}
            blePhase={blePhase}
            bleDetail={bleDetail}
            bleError={bleError}
            bleDeviceName={bleDeviceName}
            rememberedBleDevices={rememberedBleDevices}
            onConnectWebBle={onConnectWebBle}
            onReconnectWebBle={onReconnectWebBle}
            onDisconnectWebBle={onDisconnectWebBle}
            onForgetWebBle={onForgetWebBle}
            onUseWebBle={onUseWebBle}
            onUseBridge={onUseBridge}
          />
        </div>
      </div>
    </div>
  );
};
