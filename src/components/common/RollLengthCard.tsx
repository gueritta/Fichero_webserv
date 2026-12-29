import React from 'react';
import { AlertTriangle, ScrollText } from 'lucide-react';
import type { RollTrackerState, SheetPreset } from '../../types/studio';
import {
  formatLengthMm,
  formatLengthWithBoth,
  getDefaultRollPresets,
  getRemainingLengthMm,
  getShortageMm,
} from '../../utils/rollTracker';

export interface RollLengthCardProps {
  tracker: RollTrackerState;
  rollPresets?: SheetPreset[];
  showPresetSelector?: boolean;
  requiredLengthMm?: number;
  requiredLabel?: string;
  onSelectRollPreset?: (preset: SheetPreset) => void;
  onToggleResetOnApply: (checked: boolean) => void;
  onManualReset: () => void;
  onChangeTotalLengthM?: (meters: number) => void;
}

export const RollLengthCard: React.FC<RollLengthCardProps> = ({
  tracker,
  rollPresets = [],
  showPresetSelector = false,
  requiredLengthMm,
  requiredLabel = 'This print',
  onSelectRollPreset,
  onToggleResetOnApply,
  onManualReset,
  onChangeTotalLengthM,
}) => {
  const remainingMm = getRemainingLengthMm(tracker);
  const usedPct =
    tracker.totalLengthMm > 0
      ? Math.min(100, (tracker.printedLengthMm / tracker.totalLengthMm) * 100)
      : 100;
  const hasRequired = typeof requiredLengthMm === 'number' && requiredLengthMm > 0;
  const shortageMm = hasRequired ? getShortageMm(tracker, requiredLengthMm) : 0;
  const doesNotFit = hasRequired ? requiredLengthMm > remainingMm : remainingMm <= 0;
  const afterPrintMm = hasRequired ? Math.max(0, remainingMm - requiredLengthMm) : remainingMm;
  const nextUsedPct =
    hasRequired && tracker.totalLengthMm > 0
      ? Math.min(100, ((tracker.printedLengthMm + requiredLengthMm) / tracker.totalLengthMm) * 100)
      : usedPct;
  const isFresh = tracker.printedLengthMm <= 0;
  const availableRolls = getDefaultRollPresets(rollPresets);

  return (
    <div className="space-y-2.5">
      {showPresetSelector && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#eceef2] flex items-center gap-1.5">
              <ScrollText className="w-3.5 h-3.5 text-[#e85d2a]" />
              Active Roll
            </span>
            <label className="flex items-center gap-1.5 text-[10px] text-[#98a0ae] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={tracker.resetOnApply}
                onChange={(e) => onToggleResetOnApply(e.target.checked)}
                className="accent-[#e85d2a]"
              />
              <span>Reset on change</span>
            </label>
          </div>
          {availableRolls.length > 0 && onSelectRollPreset && (
            <select
              value={tracker.rollId || ''}
              onChange={(e) => {
                const chosen = availableRolls.find((p) => p.id === e.target.value);
                if (chosen) onSelectRollPreset(chosen);
              }}
              className="studio-input text-[11px]"
            >
              {!tracker.rollId || !availableRolls.some((r) => r.id === tracker.rollId) ? (
                <option value={tracker.rollId || ''}>
                  {tracker.rollName} ({formatLengthMm(tracker.totalLengthMm)})
                </option>
              ) : null}
              {availableRolls.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.w}mm × {r.rollLengthM}m)
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div
        className={`p-2.5 rounded-lg border space-y-2 ${
          doesNotFit
            ? 'bg-[#211315] border-red-500/60'
            : 'bg-[#111214] border-[#262932]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-medium text-[#eceef2] truncate" title={tracker.rollName}>
            {tracker.rollName}
          </span>
          <span className="font-mono tabular-nums text-[#7f8796] shrink-0">
            {formatLengthMm(tracker.totalLengthMm)}
          </span>
        </div>

        {/* Roll length consumption bar */}
        <div className="h-2 rounded-full bg-[#1e2026] overflow-hidden relative">
          {hasRequired && (
            <div
              className={`absolute inset-y-0 left-0 transition-all ${
                doesNotFit ? 'bg-red-500/70' : 'bg-[#e85d2a]/35'
              }`}
              style={{ width: `${nextUsedPct}%` }}
            />
          )}
          <div
            className={`relative h-full transition-all ${
              doesNotFit ? 'bg-red-500' : usedPct >= 85 ? 'bg-amber-400' : 'bg-[#e85d2a]'
            }`}
            style={{ width: `${usedPct}%` }}
          />
        </div>

        <div className="space-y-1 text-[10px] font-mono tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="text-[#98a0ae]">Printed</span>
            <span className="text-[#eceef2]">{formatLengthWithBoth(tracker.printedLengthMm)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#98a0ae]">Remaining</span>
            <span className={doesNotFit ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
              {formatLengthWithBoth(remainingMm)}
            </span>
          </div>
          {hasRequired && (
            <>
              <div className="flex justify-between gap-2 pt-1 border-t border-[#23262e]">
                <span className="text-[#98a0ae]">{requiredLabel}</span>
                <span className={doesNotFit ? 'text-red-300 font-semibold' : 'text-[#eceef2]'}>
                  {formatLengthWithBoth(requiredLengthMm)}
                </span>
              </div>
              {!doesNotFit && (
                <div className="flex justify-between gap-2 text-[#7f8796]">
                  <span>After print</span>
                  <span>{formatLengthMm(afterPrintMm)} left</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Manual length reset checkbox + optional custom roll length */}
        <div className="pt-1.5 border-t border-[#23262e] flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[10.5px] text-[#d5d9e2] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isFresh}
              onChange={(e) => {
                if (e.target.checked || !isFresh) {
                  onManualReset();
                }
              }}
              className="accent-[#e85d2a]"
            />
            <span>Reset length manually</span>
          </label>
          {onChangeTotalLengthM && (
            <label className="flex items-center gap-1 text-[9.5px] text-[#7f8796] shrink-0">
              <span>Roll</span>
              <input
                type="number"
                min={0.1}
                max={500}
                step={0.05}
                value={Math.round((tracker.totalLengthMm / 1000) * 100) / 100}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  if (Number.isFinite(m) && m >= 0.1 && m <= 500) {
                    onChangeTotalLengthM(m);
                  }
                }}
                className="w-[54px] px-1 py-0.5 rounded bg-[#181a20] border border-[#2f333d] text-[10px] font-mono tabular-nums text-[#eceef2] text-right"
              />
              <span>m</span>
            </label>
          )}
        </div>

        {doesNotFit && (
          <div className="p-2 rounded-md bg-[#341418] border border-red-500/70 text-[10.5px] text-red-200 flex gap-1.5 items-start">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
            <div className="leading-snug">
              <div className="font-semibold text-red-300">
                Doesn't fit remaining roll length
              </div>
              {hasRequired ? (
                <div className="mt-0.5">
                  Needs {formatLengthMm(requiredLengthMm)}, only {formatLengthMm(remainingMm)} left
                  {shortageMm > 0 ? ` (short by ${formatLengthMm(shortageMm)})` : ''}.
                </div>
              ) : (
                <div className="mt-0.5">
                  Roll is empty. Replace the roll and check reset length.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
