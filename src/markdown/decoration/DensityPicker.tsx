import React from 'react';
import { THERMAL_DENSITY_SWATCHES } from '../types';

const greyToPreviewBg = (grey: number) => {
  const v = Math.round((1 - Math.max(0, Math.min(100, grey)) / 100) * 255);
  return `rgb(${v}, ${v}, ${v})`;
};

export interface DensityPickerProps {
  label?: string;
  grey: number;
  onChange: (grey: number, commit?: boolean) => void;
}

/** Discrete 0–100% thermal ink density ramp + fine integer slider fitted to nested width. */
export const DensityPicker: React.FC<DensityPickerProps> = ({
  label = 'Grey / density',
  grey,
  onChange,
}) => (
  <div className="space-y-1.5 min-w-0">
    <div className="flex items-center justify-between text-[10px] gap-2">
      <span className="text-[#98a0ae] truncate">{label}</span>
      <span className="font-mono tabular-nums text-[#d5d9e2] shrink-0">{Math.round(grey)}%</span>
    </div>
    <div className="flex items-center gap-1 min-w-0" role="radiogroup" aria-label={label}>
      {THERMAL_DENSITY_SWATCHES.map((sw) => {
        const active = Math.abs(Math.round(grey) - sw.grey) <= 4;
        return (
          <button
            key={sw.grey}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${sw.label} ink density`}
            onClick={() => onChange(sw.grey, true)}
            className={`studio-no-touch-min flex-1 min-w-0 h-5 rounded border transition-transform ${
              active
                ? 'border-[#e85d2a] ring-1 ring-[#e85d2a]'
                : 'border-[#4b5162] hover:border-[#98a0ae]'
            }`}
            style={{ backgroundColor: greyToPreviewBg(sw.grey) }}
          />
        );
      })}
    </div>
    <input
      type="range"
      min={0}
      max={100}
      step={5}
      value={Math.round(grey)}
      onChange={(e) => onChange(Number(e.target.value), false)}
      onPointerUp={() => onChange(Math.round(grey), true)}
      onTouchEnd={() => onChange(Math.round(grey), true)}
      className="w-full min-w-0 studio-slider"
    />
  </div>
);
