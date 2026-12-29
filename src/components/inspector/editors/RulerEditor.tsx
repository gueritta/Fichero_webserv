import React from 'react';
import {
  DOTS_PER_MM,
  type RulerElement,
  type RulerOrientation,
  type RulerUnit,
  type SceneElement,
} from '../../../types/studio';
import { computeRecommendedRulerHeightMm } from '../../../engine/thermal/rulerRenderer';

const UNIT_OPTIONS: Array<{ id: RulerUnit; label: string; hint: string }> = [
  { id: 'cm', label: 'cm', hint: 'Centimeters (1 mm ticks)' },
  { id: 'inch', label: 'in', hint: 'Inches (1/16" ticks)' },
  { id: 'pt', label: 'pt', hint: 'PostScript points (72 pt/in)' },
  { id: 'px', label: 'px', hint: 'Pixels at selected DPI' },
];

const DPI_PRESETS = [72, 96, 150, 200, 203, 300, 600] as const;

const ORIENTATION_OPTIONS: Array<{ id: RulerOrientation; label: string }> = [
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'both', label: 'Both' },
];

export interface RulerEditorProps {
  el: RulerElement;
  labelWidthMm: number;
  onChangeElement: (
    id: string,
    patch: Partial<SceneElement>,
    commit?: boolean,
    historyLabel?: string
  ) => void;
}

export const RulerEditor: React.FC<RulerEditorProps> = ({
  el,
  labelWidthMm,
  onChangeElement,
}) => {
  const units: RulerUnit[] =
    Array.isArray(el.units) && el.units.length > 0 ? el.units : ['cm', 'inch'];
  const dpi = Math.max(30, Math.min(1200, Math.round(el.dpi || 203)));
  const headDpi = Math.round(DOTS_PER_MM * 25.4);
  const pxPerMm = dpi / 25.4;
  const spansOutside =
    el.w > labelWidthMm + 0.05 || el.x < -0.05 || el.x + el.w > labelWidthMm + 0.05;

  const toggleUnit = (unit: RulerUnit) => {
    const exists = units.includes(unit);
    let next: RulerUnit[];
    if (exists) {
      if (units.length === 1) return; // keep at least one unit active
      next = units.filter((u) => u !== unit);
    } else {
      // Preserve canonical display order
      next = UNIT_OPTIONS.map((o) => o.id).filter(
        (id) => units.includes(id) || id === unit
      );
    }
    const nextH = computeRecommendedRulerHeightMm(next.length, el.showDpiLegend !== false);
    onChangeElement(
      el.id,
      { units: next, h: nextH },
      true,
      `Ruler scale: ${next.join(' + ')}`
    );
  };

  const applyWidth = (nextW: number, matchMediaWidth: boolean, x = matchMediaWidth ? 0 : el.x) => {
    onChangeElement(
      el.id,
      {
        x: Math.round(x * 10) / 10,
        w: Math.max(5, Math.min(2000, Math.round(nextW * 10) / 10)),
        matchMediaWidth,
      },
      true,
      matchMediaWidth ? 'Match sheet width' : 'Resize ruler width'
    );
  };

  return (
    <div className="space-y-3">
      {/* Multi-unit scale selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[#98a0ae]">Units (select one or more)</span>
          <span className="font-mono text-[#6d7585]">{units.join(' · ')}</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {UNIT_OPTIONS.map((u) => {
            const active = units.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                title={u.hint}
                aria-pressed={active}
                onClick={() => toggleUnit(u.id)}
                className={`min-h-[36px] rounded-lg border text-[12px] font-mono font-semibold transition-colors ${
                  active
                    ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                    : 'bg-[#1e2026] border-[#2f333d] text-[#b8bfcc] hover:bg-[#2a2d36] hover:text-white'
                }`}
              >
                {u.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic width & media matching */}
      <div className="space-y-2 p-2.5 rounded-lg bg-[#111214] border border-[#262932]">
        <label className="flex items-center justify-between gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <span className="flex items-center gap-2 min-w-0">
            <input
              type="checkbox"
              checked={Boolean(el.matchMediaWidth)}
              onChange={(e) => {
                const on = e.target.checked;
                onChangeElement(
                  el.id,
                  on ? { matchMediaWidth: true, x: 0, w: labelWidthMm } : { matchMediaWidth: false },
                  true,
                  on ? 'Follow media width' : 'Detach ruler width'
                );
              }}
              className="accent-[#e85d2a]"
            />
            <span className="truncate">Follow media width (dynamic)</span>
          </span>
          <span className="font-mono tabular-nums text-[10px] text-[#7f8796] shrink-0">
            {labelWidthMm} mm
          </span>
        </label>

        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => applyWidth(labelWidthMm, true, 0)}
            className="min-h-[30px] px-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2] whitespace-nowrap"
          >
            Sheet
          </button>
          <button
            type="button"
            onClick={() => applyWidth(el.w + 50, false)}
            className="min-h-[30px] px-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] font-mono text-[#d5d9e2] whitespace-nowrap"
          >
            +50mm
          </button>
          <button
            type="button"
            onClick={() => applyWidth(labelWidthMm * 2, false, 0)}
            className="min-h-[30px] px-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2] whitespace-nowrap"
          >
            2×
          </button>
          <button
            type="button"
            onClick={() => applyWidth(300, false, 0)}
            className="min-h-[30px] px-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] font-mono text-[#d5d9e2] whitespace-nowrap"
          >
            30cm
          </button>
        </div>

        {spansOutside && (
          <div className="text-[10px] text-amber-300/90 leading-snug">
            Extends past the {labelWidthMm} mm sheet ({el.w} mm span). Exports print the visible slice — adjust Start offset to continue across sheets.
          </div>
        )}
      </div>

      {/* DPI for px scale & legend */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[#98a0ae]">DPI reference (px scale &amp; legend)</span>
          <span className="font-mono tabular-nums text-[#7f8796]">
            {pxPerMm.toFixed(1)} px/mm
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={30}
            max={1200}
            step={1}
            value={dpi}
            onChange={(e) => {
              const nextDpi = Math.max(30, Math.min(1200, Math.round(Number(e.target.value) || headDpi)));
              onChangeElement(el.id, { dpi: nextDpi }, true, `Ruler DPI ${nextDpi}`);
            }}
            className="studio-input font-mono tabular-nums text-[12px] flex-1"
          />
          <button
            type="button"
            onClick={() => onChangeElement(el.id, { dpi: headDpi }, true, `Ruler head DPI (${headDpi})`)}
            className="min-h-[34px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] font-mono text-[#d5d9e2] whitespace-nowrap"
            title="Match thermal print head DPI"
          >
            Head {headDpi}
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          {DPI_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChangeElement(el.id, { dpi: p }, true, `Ruler DPI ${p}`)}
              className={`min-h-[26px] px-2 rounded border text-[10px] font-mono tabular-nums transition-colors ${
                dpi === p
                  ? 'bg-[#e85d2a]/20 border-[#e85d2a] text-[#ffd3c2]'
                  : 'bg-[#1a1c22] border-[#292c34] text-[#98a0ae] hover:text-white'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Tick placement */}
      <div className="space-y-1">
        <span className="text-[10px] text-[#98a0ae]">Tick edge</span>
        <div className="grid grid-cols-3 gap-1">
          {ORIENTATION_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={(el.tickSide || 'both') === o.id}
              onClick={() =>
                onChangeElement(el.id, { tickSide: o.id }, true, `Ruler ticks: ${o.label}`)
              }
              className={`min-h-[32px] rounded-lg border text-[11px] font-medium transition-colors ${
                (el.tickSide || 'both') === o.id
                  ? 'bg-[#262932] border-[#4b5162] text-white'
                  : 'bg-[#1a1c22] border-[#292c34] text-[#98a0ae] hover:text-white'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Start offset & stroke */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Start offset (mm)</span>
          <input
            type="number"
            step={1}
            min={-2000}
            max={2000}
            value={el.startOffsetMm ?? 0}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isFinite(v)) return;
              onChangeElement(el.id, { startOffsetMm: Math.max(-2000, Math.min(2000, v)) }, true, 'Ruler start offset');
            }}
            className="studio-input font-mono tabular-nums text-[12px]"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Stroke (mm)</span>
          <input
            type="number"
            step={0.05}
            min={0.1}
            max={1.5}
            value={el.strokeWidthMm ?? 0.25}
            onChange={(e) =>
              onChangeElement(
                el.id,
                { strokeWidthMm: Math.max(0.1, Math.min(1.5, Number(e.target.value) || 0.25)) },
                true,
                'Ruler stroke'
              )
            }
            className="studio-input font-mono tabular-nums text-[12px]"
          />
        </label>
      </div>

      {/* Display toggles */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-0.5">
        <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={el.showNumbers !== false}
            onChange={(e) =>
              onChangeElement(el.id, { showNumbers: e.target.checked }, true, 'Toggle ruler numbers')
            }
            className="accent-[#e85d2a]"
          />
          Numbers
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={el.showUnitLabels !== false}
            onChange={(e) =>
              onChangeElement(el.id, { showUnitLabels: e.target.checked }, true, 'Toggle unit labels')
            }
            className="accent-[#e85d2a]"
          />
          Unit labels
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={el.showDpiLegend !== false}
            onChange={(e) => {
              const show = e.target.checked;
              const nextH = computeRecommendedRulerHeightMm(units.length, show);
              onChangeElement(
                el.id,
                { showDpiLegend: show, h: nextH },
                true,
                'Toggle DPI legend'
              );
            }}
            className="accent-[#e85d2a]"
          />
          DPI legend
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={el.showBaseline !== false}
            onChange={(e) =>
              onChangeElement(el.id, { showBaseline: e.target.checked }, true, 'Toggle ruler border')
            }
            className="accent-[#e85d2a]"
          />
          Baseline rule
        </label>
      </div>
    </div>
  );
};
