import React from 'react';
import { BatteryCharging, ListOrdered } from 'lucide-react';
import {
  ROLL_PCT_CRITICAL_THRESHOLD,
  ROLL_PCT_WARN_THRESHOLD,
} from '../../../constants/machineConfig';
import type { PrinterStatus } from '../../../types/studio';
import { formatLengthMm } from '../../../utils/rollTracker';
import { BatterySparkline } from '../../common/BatterySparkline';
import { formatClockTime } from '../formatters';

export interface MonitorKpiStripProps {
  machineLabel: string;
  machineDotClass: string;
  transportLabel: string;
  lastChecked: number | null;
  batteryPct: number | null;
  lowBattery: boolean;
  batteryHistory: PrinterStatus['batteryHistory'];
  remainingMm: number;
  rollPct: number;
  rollName: string;
  upcomingCount: number;
  completedCount: number;
  onOpenQueueTab: () => void;
}

export const MonitorKpiStrip: React.FC<MonitorKpiStripProps> = ({
  machineLabel,
  machineDotClass,
  transportLabel,
  lastChecked,
  batteryPct,
  lowBattery,
  batteryHistory,
  remainingMm,
  rollPct,
  rollName,
  upcomingCount,
  completedCount,
  onOpenQueueTab,
}) => {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {/* KPI 1: Status */}
      <div className="p-3.5 rounded-xl bg-[#141519] border border-[#242731] flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
          <span>Device State</span>
          <span className={`w-2 h-2 rounded-full ${machineDotClass}`} />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[20px] font-semibold text-[#eceef2] tracking-tight">
            {machineLabel}
          </span>
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-[#8e96a6]">
          <span className="truncate">{transportLabel}</span>
          <span className="font-mono tabular-nums shrink-0">{formatClockTime(lastChecked)}</span>
        </div>
      </div>

      {/* KPI 2: Battery */}
      <div
        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2 ${
          lowBattery ? 'bg-amber-500/5 border-amber-500/35' : 'bg-[#141519] border-[#242731]'
        }`}
      >
        <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
          <span className="flex items-center gap-1">
            <BatteryCharging
              className={`w-3.5 h-3.5 ${lowBattery ? 'text-amber-400' : 'text-[#8e96a6]'}`}
            />
            Battery
          </span>
          {batteryHistory.length > 1 && (
            <span className="font-mono text-[9.5px] text-[#6f7787]">
              {batteryHistory.length} pts
            </span>
          )}
        </div>
        <div className="flex items-end justify-between gap-2">
          <span
            className={`text-[22px] font-mono font-semibold tabular-nums leading-none ${
              lowBattery ? 'text-amber-300' : 'text-[#eceef2]'
            }`}
          >
            {batteryPct !== null ? `${batteryPct}%` : '—'}
          </span>
          {batteryHistory.length > 1 && (
            <BatterySparkline
              history={batteryHistory}
              strokeColor={lowBattery ? '#fbbf24' : '#e85d2a'}
              width={160}
              height={28}
              verticalPad={8}
              strokeWidth={2}
              className="w-20 h-7 shrink-0"
            />
          )}
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#23262e] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              lowBattery
                ? 'bg-amber-400'
                : batteryPct !== null
                ? 'bg-emerald-400'
                : 'bg-[#343844]'
            }`}
            style={{ width: `${batteryPct ?? 0}%` }}
          />
        </div>
      </div>

      {/* KPI 3: Active Roll */}
      <div className="p-3.5 rounded-xl bg-[#141519] border border-[#242731] flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
          <span>Active Roll</span>
          <span className="font-mono tabular-nums text-[#cfd4de]">{rollPct}%</span>
        </div>
        <div className="text-[20px] font-mono font-semibold tabular-nums text-[#eceef2] leading-none truncate">
          {formatLengthMm(remainingMm)}
        </div>
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-[#23262e] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                rollPct < ROLL_PCT_CRITICAL_THRESHOLD
                  ? 'bg-red-400'
                  : rollPct < ROLL_PCT_WARN_THRESHOLD
                  ? 'bg-amber-400'
                  : 'bg-[#e85d2a]'
              }`}
              style={{ width: `${rollPct}%` }}
            />
          </div>
          <div className="text-[10px] text-[#8e96a6] truncate">{rollName}</div>
        </div>
      </div>

      {/* KPI 4: Queue */}
      <button
        type="button"
        onClick={onOpenQueueTab}
        className="p-3.5 rounded-xl bg-[#141519] hover:bg-[#191b22] border border-[#242731] text-left flex flex-col justify-between gap-2 transition-colors"
      >
        <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-[#7f8796]">
          <span>Print Queue</span>
          <ListOrdered className="w-3.5 h-3.5 text-[#8e96a6]" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[22px] font-mono font-semibold tabular-nums text-[#eceef2] leading-none">
            {upcomingCount}
          </span>
          <span className="text-[11px] text-[#8e96a6]">waiting</span>
        </div>
        <div className="text-[10.5px] text-[#8e96a6] flex items-center justify-between">
          <span>{completedCount} completed</span>
          <span className="text-[#e85d2a] font-medium">Open →</span>
        </div>
      </button>
    </div>
  );
};
