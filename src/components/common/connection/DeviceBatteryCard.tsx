import React from 'react';
import { RefreshCw } from 'lucide-react';
import {
  LOW_BATTERY_THRESHOLD_MAX,
  LOW_BATTERY_THRESHOLD_MIN,
  LOW_BATTERY_THRESHOLD_STEP,
} from '../../../constants/machineConfig';
import type { PrinterStatus } from '../../../types/studio';
import { BatterySparkline } from '../BatterySparkline';

export interface DeviceBatteryCardProps {
  status: PrinterStatus;
  onSaveThreshold: (pct: number) => void;
  onPollNow: () => void;
}

export const DeviceBatteryCard: React.FC<DeviceBatteryCardProps> = ({
  status,
  onSaveThreshold,
  onPollNow,
}) => {
  const hist = status.batteryHistory;

  return (
    <>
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
          min={LOW_BATTERY_THRESHOLD_MIN}
          max={LOW_BATTERY_THRESHOLD_MAX}
          step={LOW_BATTERY_THRESHOLD_STEP}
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
          {hist.length > 1 ? (
            <BatterySparkline history={hist} width={220} height={48} verticalPad={10} />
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
    </>
  );
};
