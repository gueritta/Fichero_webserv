import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { DitherMode, PrinterStatus } from '../../types/studio';
import { COPIES_RANGE, DENSITY_RANGE, SPEED_RANGE } from './printReviewConfig';

export interface PrintReviewQualityPanelProps {
  printer: PrinterStatus;
  copies: number;
  density: number;
  speed: number;
  onChangeCopies: (copies: number) => void;
  onUpdateQuality: (patch: { density?: number; speed?: number; dither?: DitherMode }) => void;
}

export const PrintReviewQualityPanel: React.FC<PrintReviewQualityPanelProps> = ({
  printer,
  copies,
  density,
  speed,
  onChangeCopies,
  onUpdateQuality,
}) => {
  const isLowBattery =
    printer.connected && printer.batteryPct !== null && printer.batteryPct <= printer.lowBatteryThreshold;
  const densitySpeedWarn = density >= 8 && speed <= 2;
  const faintWarn = density <= 3 && speed >= 4;

  return (
    <>
      {!printer.connected ? (
        <div className="p-2.5 rounded-lg bg-[#231d19] border border-[#5a3926] text-[11px] text-[#f0c7a8] flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#e85d2a]" />
          <div>
            <div className="font-medium text-[#ffd8be]">Printer bridge offline</div>
            <div className="opacity-85 mt-0.5">
              Stage in the local queue, or export PDF, 1-bit PNG, or GS v 0 raster below.
            </div>
          </div>
        </div>
      ) : isLowBattery ? (
        <div className="p-2.5 rounded-lg bg-[#2a1c1c] border border-[#6e3333] text-[11px] text-[#f5b7b7] flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <div>
            <div className="font-medium">Low battery ({printer.batteryPct}%)</div>
            <div className="opacity-85 mt-0.5">
              Charge before printing multi-copy or split runs to avoid mid-label drop.
            </div>
          </div>
        </div>
      ) : (
        <div className="text-[11px] text-[#98a0ae] font-mono tabular-nums">
          Bridge connected · Battery {printer.batteryPct ?? '—'}% · SN {printer.serial || '—'}
        </div>
      )}

      <label className="space-y-1">
        <span className="text-[11px] text-[#98a0ae]">Copies</span>
        <input
          type="number"
          min={COPIES_RANGE.min}
          max={COPIES_RANGE.max}
          value={copies}
          onChange={(e) => {
            const n = Math.max(COPIES_RANGE.min, Math.min(COPIES_RANGE.max, Number(e.target.value) || 1));
            onChangeCopies(n);
          }}
          className="studio-input font-mono tabular-nums"
        />
      </label>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-[#98a0ae]">Burn density</span>
          <span className="font-mono tabular-nums text-[#eceef2]">
            {density} / {DENSITY_RANGE.max}
          </span>
        </div>
        <input
          type="range"
          min={DENSITY_RANGE.min}
          max={DENSITY_RANGE.max}
          value={density}
          onChange={(e) => onUpdateQuality({ density: Number(e.target.value) })}
          className="w-full studio-slider"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-[#98a0ae]">Feed speed</span>
          <span className="font-mono tabular-nums text-[#eceef2]">
            {speed} / {SPEED_RANGE.max}
          </span>
        </div>
        <input
          type="range"
          min={SPEED_RANGE.min}
          max={SPEED_RANGE.max}
          value={speed}
          onChange={(e) => onUpdateQuality({ speed: Number(e.target.value) })}
          className="w-full studio-slider"
        />
        {densitySpeedWarn && (
          <p className="text-[11px] text-amber-400">
            Slow feed + high density may bleed on coated thermal stock.
          </p>
        )}
        {faintWarn && (
          <p className="text-[11px] text-amber-400">
            Fast feed + low density may print faint.
          </p>
        )}
      </div>
    </>
  );
};
