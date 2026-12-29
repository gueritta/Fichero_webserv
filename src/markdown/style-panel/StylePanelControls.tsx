import React from 'react';

export const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit, onChange }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[11px]">
      <span className="text-[#98a0ae]">{label}</span>
      <span className="font-mono tabular-nums text-[#eceef2]">
        {Number.isInteger(step) ? value : value.toFixed(step < 0.01 ? 3 : 2)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);

export const ColorRow: React.FC<{
  label: string;
  value: string;
  allowTransparent?: boolean;
  onChange: (v: string) => void;
}> = ({ label, value, allowTransparent, onChange }) => {
  const isTransparent = value === 'transparent';
  const swatchHex = isTransparent ? '#ffffff' : value;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-[#98a0ae] truncate">{label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        {allowTransparent && (
          <button
            type="button"
            onClick={() => onChange(isTransparent ? '#f3f4f6' : 'transparent')}
            className={`px-1.5 py-0.5 rounded text-[10px] border ${
              isTransparent
                ? 'border-[#e85d2a] text-[#e85d2a]'
                : 'border-[#2f333d] text-[#98a0ae]'
            }`}
          >
            None
          </button>
        )}
        <input
          type="color"
          value={swatchHex.startsWith('#') && swatchHex.length === 7 ? swatchHex : '#111827'}
          onChange={(e) => onChange(e.target.value)}
          className="w-7 h-6 rounded border border-[#323642] bg-transparent cursor-pointer p-0"
        />
        <span className="text-[10px] font-mono text-[#98a0ae] w-14 text-right truncate">
          {isTransparent ? 'none' : value}
        </span>
      </div>
    </div>
  );
};
