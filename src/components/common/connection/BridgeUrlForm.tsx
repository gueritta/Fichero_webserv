import React, { useEffect, useState } from 'react';
import { BRIDGE_DEFAULT_URL_PLACEHOLDER } from '../../../constants/machineConfig';

export interface BridgeUrlFormProps {
  bridgeUrl: string;
  onSaveBridgeUrl: (url: string) => void;
}

export const BridgeUrlForm: React.FC<BridgeUrlFormProps> = ({ bridgeUrl, onSaveBridgeUrl }) => {
  const [urlDraft, setUrlDraft] = useState(bridgeUrl);

  useEffect(() => {
    setUrlDraft(bridgeUrl);
  }, [bridgeUrl]);

  return (
    <div className="space-y-1.5">
      <label className="text-[11px] text-[#98a0ae] block">Local WiFi / HTTP bridge URL</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={urlDraft}
          onChange={(e) => setUrlDraft(e.target.value)}
          placeholder={BRIDGE_DEFAULT_URL_PLACEHOLDER}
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
  );
};
