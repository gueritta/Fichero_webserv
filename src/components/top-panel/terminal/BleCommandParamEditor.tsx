import React from 'react';
import { DOTS_PER_MM } from '../../../types/studio';
import type { CommandParamSpec } from '../../../utils/printerProtocol';

export interface BleCommandParamEditorProps {
  params: readonly CommandParamSpec[];
  paramValues: Record<string, number | string>;
  onUpdateParam: (paramId: string, value: number | string) => void;
}

export const BleCommandParamEditor: React.FC<BleCommandParamEditorProps> = ({
  params,
  paramValues,
  onUpdateParam,
}) => {
  if (params.length === 0) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {params.map((spec) => {
        const value = paramValues[spec.id] ?? spec.defaultValue;

        if (spec.type === 'enum' && spec.options) {
          return (
            <label key={spec.id} className="space-y-1 text-[11px]">
              <span className="text-[#98a0ae] block">{spec.label}</span>
              <select
                value={Number(value)}
                onChange={(e) => onUpdateParam(spec.id, Number(e.target.value))}
                className="w-full min-h-[34px] px-2 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] text-[11.5px] font-mono outline-none focus:border-[#e85d2a]"
              >
                {spec.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          );
        }

        if (spec.type === 'ascii') {
          return (
            <label key={spec.id} className="space-y-1 text-[11px] sm:col-span-2">
              <span className="text-[#98a0ae] block">{spec.label}</span>
              <input
                type="text"
                value={String(value)}
                onChange={(e) => onUpdateParam(spec.id, e.target.value)}
                className="w-full min-h-[34px] px-2.5 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] text-[11.5px] font-mono outline-none focus:border-[#e85d2a]"
              />
            </label>
          );
        }

        const numVal = Number(value) || 0;
        const min = spec.min ?? 0;
        const max = spec.max ?? 255;

        return (
          <label key={spec.id} className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#98a0ae]">{spec.label}</span>
              <span className="font-mono tabular-nums text-[#7f8796]">
                0x{numVal.toString(16).toUpperCase().padStart(2, '0')}
                {spec.convertToMm ? ` · ${(numVal / DOTS_PER_MM).toFixed(1)} mm` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={min}
                max={max}
                value={Math.min(max, Math.max(min, numVal))}
                onChange={(e) => onUpdateParam(spec.id, Number(e.target.value))}
                className="flex-1 accent-[#e85d2a]"
              />
              <input
                type="number"
                min={min}
                max={max}
                value={numVal}
                onChange={(e) =>
                  onUpdateParam(
                    spec.id,
                    Math.max(min, Math.min(max, Number(e.target.value) || 0))
                  )
                }
                className="w-16 min-h-[32px] px-1.5 rounded-md bg-[#0e0f12] border border-[#2b2f3a] text-[#eceef2] font-mono tabular-nums text-right text-[11.5px] outline-none focus:border-[#e85d2a]"
              />
            </div>
            {spec.helper && (
              <span className="text-[10px] text-[#6e7685] block">{spec.helper}</span>
            )}
          </label>
        );
      })}
    </div>
  );
};
