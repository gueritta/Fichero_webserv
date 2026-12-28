import React from 'react';
import {
  DEFAULT_BORDER_SIDES,
  DEFAULT_DYNAMIC_LAYOUT,
  THERMAL_GREY_SWATCHES,
  type BorderSides,
  type BorderStyleKind,
  type DynamicFlowMode,
  type DynamicUpdateTiming,
  type MarkdownDynamicLayout,
} from './types';
import { resolveBorderSides, snapToThermalGrey } from './themes';

const BORDER_STYLES: Array<{ id: BorderStyleKind; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'double', label: 'Double' },
];

const SIDE_KEYS: Array<{ key: keyof BorderSides; short: string; label: string }> = [
  { key: 'top', short: 'T', label: 'Top border' },
  { key: 'right', short: 'R', label: 'Right border' },
  { key: 'bottom', short: 'B', label: 'Bottom border' },
  { key: 'left', short: 'L', label: 'Left border' },
];

interface ThermalGreySwatchesProps {
  label?: string;
  value: string;
  onChange: (hex: string) => void;
}

/** Discrete thermal-safe grey ramp selector (no free color picker). */
export const ThermalGreySwatches: React.FC<ThermalGreySwatchesProps> = ({
  label = 'Border grey',
  value,
  onChange,
}) => {
  const snapped = snapToThermalGrey(value || '#000000');
  const activeSwatch = THERMAL_GREY_SWATCHES.find((s) => s.hex === snapped) || THERMAL_GREY_SWATCHES[0];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-[#98a0ae]">{label}</span>
        <span className="font-mono text-[#eceef2]">{activeSwatch.label}</span>
      </div>
      <div className="grid grid-cols-7 gap-1" role="radiogroup" aria-label={label}>
        {THERMAL_GREY_SWATCHES.map((sw) => {
          const active = sw.hex === snapped;
          return (
            <button
              key={sw.hex}
              type="button"
              role="radio"
              aria-checked={active}
              title={`${sw.label} (${sw.hex})`}
              onClick={() => onChange(sw.hex)}
              className={`h-6 rounded border transition-all ${
                active
                  ? 'border-[#e85d2a] ring-1 ring-[#e85d2a] scale-[1.06]'
                  : 'border-[#3a3e49] hover:border-[#8e96a6]'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          );
        })}
      </div>
    </div>
  );
};

interface BorderControlsProps {
  style: BorderStyleKind;
  width: number;
  color: string;
  sides?: BorderSides;
  radius: number;
  onChange: (
    patch: {
      borderStyle?: BorderStyleKind;
      borderWidth?: number;
      borderColor?: string;
      borderSides?: BorderSides;
      borderRadius?: number;
    },
    commit?: boolean
  ) => void;
}

export const ThermalBorderControls: React.FC<BorderControlsProps> = ({
  style,
  width,
  color,
  sides,
  radius,
  onChange,
}) => {
  const resolved = resolveBorderSides(sides);
  const allOn = resolved.top && resolved.right && resolved.bottom && resolved.left;

  const toggleSide = (key: keyof BorderSides) => {
    const next: BorderSides = { ...resolved, [key]: !resolved[key] };
    onChange({ borderSides: next }, true);
  };

  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <span className="text-[10px] text-[#98a0ae]">Border style</span>
        <div className="grid grid-cols-5 gap-1">
          {BORDER_STYLES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onChange(
                  {
                    borderStyle: opt.id,
                    borderWidth:
                      opt.id === 'none'
                        ? width
                        : opt.id === 'double'
                        ? Math.max(3, width || 3)
                        : Math.max(1, width || 1),
                    borderColor: snapToThermalGrey(color || '#000000'),
                  },
                  true
                )
              }
              className={`py-1 px-0.5 rounded text-[10px] font-medium border transition-colors ${
                style === opt.id
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {style !== 'none' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Width</span>
                <span className="font-mono tabular-nums text-[#eceef2]">{width}px</span>
              </div>
              <input
                type="range"
                min={style === 'double' ? 3 : 1}
                max={10}
                step={0.5}
                value={Math.max(style === 'double' ? 3 : 1, width || 1)}
                onChange={(e) => onChange({ borderWidth: Number(e.target.value) }, false)}
                onPointerUp={(e) => onChange({ borderWidth: Number((e.target as HTMLInputElement).value) }, true)}
                onTouchEnd={(e) => onChange({ borderWidth: Number((e.target as HTMLInputElement).value) }, true)}
                className="w-full studio-slider"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Radius</span>
                <span className="font-mono tabular-nums text-[#eceef2]">{radius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={32}
                step={1}
                value={radius}
                onChange={(e) => onChange({ borderRadius: Number(e.target.value) }, false)}
                onPointerUp={(e) => onChange({ borderRadius: Number((e.target as HTMLInputElement).value) }, true)}
                onTouchEnd={(e) => onChange({ borderRadius: Number((e.target as HTMLInputElement).value) }, true)}
                className="w-full studio-slider"
              />
            </label>
          </div>

          {/* Optional per-side borders */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#98a0ae]">Sides</span>
            <div className="flex items-center gap-1">
              {SIDE_KEYS.map(({ key, short, label }) => (
                <button
                  key={key}
                  type="button"
                  title={label}
                  aria-pressed={resolved[key]}
                  onClick={() => toggleSide(key)}
                  className={`w-6 h-6 rounded text-[10px] font-mono font-semibold border transition-colors ${
                    resolved[key]
                      ? 'bg-[#e85d2a]/20 border-[#e85d2a] text-[#eceef2]'
                      : 'bg-[#111214] border-[#2b2e37] text-[#6b7280] hover:text-[#d5d9e2]'
                  }`}
                >
                  {short}
                </button>
              ))}
              {!allOn && (
                <button
                  type="button"
                  onClick={() => onChange({ borderSides: { ...DEFAULT_BORDER_SIDES } }, true)}
                  className="px-1.5 h-6 rounded text-[10px] border border-[#2f333d] bg-[#1e2026] text-[#98a0ae] hover:text-white"
                >
                  All
                </button>
              )}
            </div>
          </div>

          <ThermalGreySwatches
            label="Border grey (thermal-safe)"
            value={color}
            onChange={(borderColor) => onChange({ borderColor }, true)}
          />
        </>
      )}
    </div>
  );
};

interface DynamicLayoutControlsProps {
  value?: MarkdownDynamicLayout;
  onChange: (next: MarkdownDynamicLayout, commit?: boolean) => void;
}

const FLOW_MODES: Array<{ id: DynamicFlowMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'wrap', label: 'Wrap around' },
  { id: 'push', label: 'Push away' },
];

const TIMING_MODES: Array<{ id: DynamicUpdateTiming; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'settle', label: 'On settle' },
];

export const DynamicLayoutControls: React.FC<DynamicLayoutControlsProps> = ({ value, onChange }) => {
  const dyn: MarkdownDynamicLayout = {
    ...DEFAULT_DYNAMIC_LAYOUT,
    ...(value || {}),
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#eceef2]">Dynamic Reflow</span>
        <span className="text-[10px] text-[#7f8796]">Content only</span>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {FLOW_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={dyn.mode === m.id}
            onClick={() => onChange({ ...dyn, mode: m.id }, true)}
            className={`py-1 px-1 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
              dyn.mode === m.id
                ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <p className="text-[10px] text-[#7f8796] leading-snug">
        {dyn.mode === 'off'
          ? 'Fixed layout — box stays where placed and ignores overlapping objects.'
          : dyn.mode === 'wrap'
          ? 'Reflows lines around overlapping objects. The Markdown box itself never moves or resizes.'
          : 'Pushes text blocks cleanly below overlapping objects at full width. The box itself never moves or resizes.'}
      </p>

      {dyn.mode !== 'off' && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#98a0ae]">Update timing</span>
            <div className="grid grid-cols-2 gap-1">
              {TIMING_MODES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={dyn.timing === t.id}
                  onClick={() => onChange({ ...dyn, timing: t.id }, true)}
                  className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                    dyn.timing === t.id
                      ? 'bg-[#e85d2a]/20 border-[#e85d2a] text-[#eceef2]'
                      : 'bg-[#111214] border-[#2b2e37] text-[#98a0ae] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#98a0ae]">Clearance margin</span>
              <span className="font-mono tabular-nums text-[#eceef2]">{dyn.clearancePx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={dyn.clearancePx}
              onChange={(e) => onChange({ ...dyn, clearancePx: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                onChange({ ...dyn, clearancePx: Number((e.target as HTMLInputElement).value) }, true)
              }
              onTouchEnd={(e) =>
                onChange({ ...dyn, clearancePx: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full studio-slider"
            />
          </div>
        </div>
      )}
    </div>
  );
};
