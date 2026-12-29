import React from 'react';
import { AlertTriangle, Scissors } from 'lucide-react';
import { MAX_RECOMMENDED_ROLL_M } from '../../utils/printPresets';
import { MAX_WIDTH_MM } from '../../types/studio';
import type { SplitPlan } from '../../utils/printSplitPdf';

export interface PrintSplitSectionProps {
  enabled: boolean;
  splitCount: number;
  pageWidthMm: number;
  copies: number;
  plan: SplitPlan;
  downscaled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onChangeSplitCount: (count: number) => void;
  onChangePageWidthMm: (widthMm: number) => void;
  bare?: boolean;
}

export const PrintSplitSection: React.FC<PrintSplitSectionProps> = ({
  enabled,
  splitCount,
  pageWidthMm,
  copies,
  plan,
  downscaled,
  onToggleEnabled,
  onChangeSplitCount,
  onChangePageWidthMm,
  bare = false,
}) => {
  return (
    <div className={bare ? 'space-y-2.5' : 'space-y-2.5 pt-3 border-t border-[#292c34]'}>
      <label className="flex items-center justify-between text-[12px] font-medium text-[#eceef2] cursor-pointer">
        <span className="flex items-center gap-1.5">
          <Scissors className="w-3.5 h-3.5 text-[#e85d2a]" />
          Split print
        </span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          className="accent-[#e85d2a]"
        />
      </label>

      {enabled && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#98a0ae]">Prints (splits)</span>
              <input
                type="number"
                min={2}
                max={24}
                step={1}
                value={splitCount}
                onChange={(e) => {
                  const val = Math.max(2, Math.min(24, Math.round(Number(e.target.value) || 2)));
                  onChangeSplitCount(val);
                }}
                className="studio-input font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#98a0ae]">Page width (mm)</span>
              <input
                type="number"
                min={10}
                max={MAX_WIDTH_MM}
                step={0.5}
                value={pageWidthMm}
                onChange={(e) => {
                  const val = Math.max(10, Math.min(MAX_WIDTH_MM, Number(e.target.value) || 50));
                  onChangePageWidthMm(val);
                }}
                className="studio-input font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="p-2.5 rounded-lg bg-[#111214] border border-[#292c34] space-y-1 text-[10.5px] font-mono tabular-nums">
            <div className="flex justify-between text-[#98a0ae]">
              <span>Each strip</span>
              <span className="text-[#eceef2]">
                {plan.pageWidthMm.toFixed(1)} × {plan.stripHeightMm.toFixed(1)} mm
              </span>
            </div>
            <div className="flex justify-between text-[#98a0ae]">
              <span>Stitched total</span>
              <span className="text-[#eceef2]">
                {plan.totalWidthMm.toFixed(1)} × {plan.stripHeightMm.toFixed(1)} mm
              </span>
            </div>
            <div className="flex justify-between text-[#98a0ae] pt-1 border-t border-[#23262e]">
              <span>Needed roll length</span>
              <span className={plan.exceedsRollLimit ? 'text-amber-300 font-semibold' : 'text-[#eceef2]'}>
                {plan.totalRollM.toFixed(2)} m
                {copies > 1 ? ` (${copies}×)` : ''}
              </span>
            </div>
            <div className="flex justify-between text-[#7f8796] text-[10px]">
              <span>Per set ({plan.splitCount} {plan.splitCount === 1 ? 'strip' : 'strips'})</span>
              <span>{Math.round(plan.singleSetRollMm)} mm</span>
            </div>
          </div>

          {plan.exceedsRollLimit && (
            <div className="p-2.5 rounded-lg bg-[#2a1d17] border border-amber-500/50 text-[11px] text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-medium text-amber-300">
                  Roll length exceeds {MAX_RECOMMENDED_ROLL_M.toFixed(1).replace('.', ',')} m
                </div>
                <div className="opacity-90 mt-0.5">
                  Requires {plan.totalRollM.toFixed(2)} m ({Math.round(plan.totalRollMm)} mm). Reduce splits, page width, or copies, or prepare a fresh roll.
                </div>
              </div>
            </div>
          )}

          {downscaled && (
            <p className="text-[10.5px] text-[#98a0ae] leading-snug">
              Preview scaled to stay within browser canvas limits; physical PDF and dimensions remain exact.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
