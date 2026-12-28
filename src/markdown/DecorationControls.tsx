import React, { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import {
  DEFAULT_BORDER_SIDES,
  FILL_PATTERN_OPTIONS,
  LINE_PATTERN_OPTIONS,
  THERMAL_DENSITY_SWATCHES,
  type BarAlignKind,
  type BarSpanKind,
  type BorderDecorationStyle,
  type BorderSides,
  type CornerStyleKind,
  type ElementDecoration,
  type FillPatternKind,
  type LineCapKind,
  type LinePatternStyle,
  type RuleDecorationStyle,
} from './types';

interface DecorationControlsProps {
  value: ElementDecoration;
  onChange: (next: ElementDecoration, commit?: boolean) => void;
  onReset: () => void;
  elementLabel?: string;
}

const greyToPreviewBg = (grey: number) => {
  const v = Math.round((1 - Math.max(0, Math.min(100, grey)) / 100) * 255);
  return `rgb(${v}, ${v}, ${v})`;
};

/** Discrete 0–100% thermal ink density ramp + fine integer slider (no hue picker). */
const DensityPicker: React.FC<{
  label?: string;
  grey: number;
  onChange: (grey: number, commit?: boolean) => void;
}> = ({ label = 'Grey / density', grey, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[10px]">
      <span className="text-[#98a0ae]">{label}</span>
      <span className="font-mono tabular-nums text-[#d5d9e2]">{Math.round(grey)}%</span>
    </div>
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label}>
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
            className={`studio-no-touch-min w-7 h-7 rounded-md border transition-transform shrink-0 ${
              active
                ? 'border-[#e85d2a] ring-2 ring-[#e85d2a]/80 scale-105'
                : 'border-[#4b5162] hover:border-[#98a0ae]'
            }`}
            style={{ backgroundColor: greyToPreviewBg(sw.grey) }}
          />
        );
      })}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(grey)}
        onChange={(e) => onChange(Number(e.target.value), false)}
        onPointerUp={() => onChange(Math.round(grey), true)}
        onTouchEnd={() => onChange(Math.round(grey), true)}
        className="flex-1 min-w-[100px] studio-slider"
      />
    </div>
  </div>
);

interface RuleStyleSubControlsProps {
  rule: RuleDecorationStyle;
  showSpan?: boolean;
  showOffset?: boolean;
  onChange: (patch: Partial<RuleDecorationStyle>, commit?: boolean) => void;
}

/** Shared unified stroke sub-controls used identically by Border and all 4 Bars. */
const RuleStyleSubControls: React.FC<RuleStyleSubControlsProps> = ({
  rule,
  showSpan = false,
  showOffset = true,
  onChange,
}) => {
  const showDashInputs =
    rule.style === 'dashed' ||
    rule.style === 'dotted' ||
    rule.style === 'dash-dot' ||
    rule.style === 'scissors';

  return (
    <div className="space-y-2 pt-1.5">
      {/* Line style */}
      <div className="space-y-1">
        <span className="text-[10px] text-[#98a0ae]">Line style</span>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
          {LINE_PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange({ style: opt.value as LinePatternStyle }, true)}
              className={`min-h-[34px] px-1.5 rounded-md text-[10.5px] border truncate transition-colors ${
                rule.style === opt.value
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
              }`}
              title={opt.label}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Thickness (dots) + Offset (dots) */}
      <div className={`grid ${showOffset ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
        <label className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-[#98a0ae]">Width</span>
            <span className="font-mono text-[#d5d9e2]">{Math.round(rule.widthDots)} dots</span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={Math.round(rule.widthDots)}
            onChange={(e) => onChange({ widthDots: Number(e.target.value) }, false)}
            onPointerUp={() => onChange({ widthDots: Math.round(rule.widthDots) }, true)}
            onTouchEnd={() => onChange({ widthDots: Math.round(rule.widthDots) }, true)}
            className="w-full studio-slider"
          />
        </label>

        {showOffset && (
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#98a0ae]">Offset</span>
              <span className="font-mono text-[#d5d9e2]">{Math.round(rule.offsetDots)} dots</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={Math.round(rule.offsetDots)}
              onChange={(e) => onChange({ offsetDots: Number(e.target.value) }, false)}
              onPointerUp={() => onChange({ offsetDots: Math.round(rule.offsetDots) }, true)}
              onTouchEnd={() => onChange({ offsetDots: Math.round(rule.offsetDots) }, true)}
              className="w-full studio-slider"
            />
          </label>
        )}
      </div>

      {/* Custom dash [dash_dots, gap_dots] */}
      {showDashInputs && (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Dash (dots)</span>
            <input
              type="number"
              min={1}
              max={32}
              step={1}
              value={Math.round(rule.dash?.[0] ?? 4)}
              onChange={(e) =>
                onChange(
                  { dash: [Math.max(1, Math.min(32, Math.round(Number(e.target.value) || 1))), Math.round(rule.dash?.[1] ?? 2)] },
                  false
                )
              }
              onBlur={() => onChange({ dash: [Math.max(1, Math.round(rule.dash?.[0] ?? 4)), Math.max(1, Math.round(rule.dash?.[1] ?? 2))] }, true)}
              className="studio-input py-0.5 text-[10px] font-mono tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Gap (dots)</span>
            <input
              type="number"
              min={1}
              max={32}
              step={1}
              value={Math.round(rule.dash?.[1] ?? 2)}
              onChange={(e) =>
                onChange(
                  { dash: [Math.round(rule.dash?.[0] ?? 4), Math.max(1, Math.min(32, Math.round(Number(e.target.value) || 1)))] },
                  false
                )
              }
              onBlur={() => onChange({ dash: [Math.max(1, Math.round(rule.dash?.[0] ?? 4)), Math.max(1, Math.round(rule.dash?.[1] ?? 2))] }, true)}
              className="studio-input py-0.5 text-[10px] font-mono tabular-nums"
            />
          </label>
        </div>
      )}

      {/* Grey density */}
      <DensityPicker
        grey={rule.grey}
        onChange={(grey, commit) => onChange({ grey }, commit)}
      />

      {/* Cap / end style */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] text-[#98a0ae]">End cap</span>
        <div className="flex gap-1.5">
          {(['flat', 'square', 'rounded'] as LineCapKind[]).map((cap) => (
            <button
              key={cap}
              type="button"
              onClick={() => onChange({ cap }, true)}
              className={`min-h-[34px] px-2.5 rounded-md text-[10.5px] capitalize border ${
                (rule.cap || 'flat') === cap
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
              }`}
            >
              {cap}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal span & alignment */}
      {showSpan && (
        <div className="space-y-1.5 pt-1 border-t border-[#262932]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-[#98a0ae]">Width span</span>
            <div className="flex gap-1.5">
              {(['full', 'content', 'custom'] as BarSpanKind[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onChange({ span: sp }, true)}
                  className={`min-h-[34px] px-2.5 rounded-md text-[10.5px] capitalize border ${
                    (rule.span || 'full') === sp
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          {rule.span === 'custom' && (
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] text-[#98a0ae] shrink-0">Span %</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={rule.spanPercent ?? 60}
                onChange={(e) => onChange({ spanPercent: Number(e.target.value) }, false)}
                onPointerUp={() => onChange({ spanPercent: rule.spanPercent ?? 60 }, true)}
                onTouchEnd={() => onChange({ spanPercent: rule.spanPercent ?? 60 }, true)}
                className="flex-1 studio-slider"
              />
              <span className="text-[10.5px] font-mono text-[#d5d9e2] w-9 text-right">
                {rule.spanPercent ?? 60}%
              </span>
            </div>
          )}

          {rule.span && rule.span !== 'full' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-[#98a0ae]">Bar align</span>
              <div className="flex gap-1.5">
                {(['left', 'center', 'right'] as BarAlignKind[]).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => onChange({ spanAlign: al }, true)}
                    className={`min-h-[34px] px-2.5 rounded-md text-[10.5px] capitalize border ${
                      (rule.spanAlign || 'left') === al
                        ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                        : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                    }`}
                  >
                    {al}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ToggleFeatureRowProps {
  label: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children?: React.ReactNode;
  defaultExpanded?: boolean;
}

const ToggleFeatureRow: React.FC<ToggleFeatureRowProps> = ({
  label,
  enabled,
  onToggle,
  children,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="rounded-lg border border-[#272a33] bg-[#1b1d23] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 min-h-[42px]">
        <button
          type="button"
          onClick={() => {
            if (children) {
              if (!enabled) {
                onToggle(true);
                setExpanded(true);
              } else {
                setExpanded((v) => !v);
              }
            } else {
              onToggle(!enabled);
            }
          }}
          className="flex items-center gap-2 text-left min-w-0 flex-1 py-1"
        >
          {children ? (
            expanded && enabled ? (
              <ChevronDown className="w-4 h-4 text-[#e85d2a] shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[#6c7484] shrink-0" />
            )
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <span className={`text-[11.5px] truncate ${enabled ? 'text-[#eceef2] font-medium' : 'text-[#98a0ae]'}`}>
            {label}
          </span>
        </button>

        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            const next = e.target.checked;
            onToggle(next);
            if (next && children) setExpanded(true);
          }}
          aria-label={`Toggle ${label}`}
          className="accent-[#e85d2a] cursor-pointer shrink-0"
        />
      </div>

      {enabled && expanded && children && (
        <div className="px-2 pb-2 pt-0.5 border-t border-[#252830] bg-[#16181d]">
          {children}
        </div>
      )}
    </div>
  );
};

/**
 * Reusable, composable Box & Rule Decoration panel bound to any `.md` sub-element.
 * Every decoration feature can be toggled independently and combined cumulatively.
 */
export const DecorationControls: React.FC<DecorationControlsProps> = ({
  value,
  onChange,
  onReset,
  elementLabel,
}) => {
  const patchBorder = (patch: Partial<BorderDecorationStyle>, commit = false) => {
    onChange({ ...value, border: { ...value.border, ...patch } }, commit);
  };

  const patchRule = (
    key: 'barLeft' | 'barRight' | 'barBefore' | 'barAfter',
    patch: Partial<RuleDecorationStyle>,
    commit = false
  ) => {
    onChange({ ...value, [key]: { ...value[key], ...patch } }, commit);
  };

  const sides: BorderSides = value.border.sides
    ? { ...DEFAULT_BORDER_SIDES, ...value.border.sides }
    : { ...DEFAULT_BORDER_SIDES };

  const toggleSide = (side: keyof BorderSides) => {
    const nextSides = { ...sides, [side]: !sides[side] };
    patchBorder({ sides: nextSides }, true);
  };

  const allSidesOn = sides.top && sides.right && sides.bottom && sides.left;

  const activeCount = [
    value.invert,
    value.background.enabled,
    value.border.enabled,
    value.barLeft.enabled,
    value.barRight.enabled,
    value.barBefore.enabled,
    value.barAfter.enabled,
  ].filter(Boolean).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-[#eceef2] truncate">
          Box &amp; Rule Decorations{elementLabel ? ` · ${elementLabel}` : ''}
          {activeCount > 0 && (
            <span className="ml-1.5 text-[9.5px] font-mono text-[#e85d2a]">({activeCount} on)</span>
          )}
        </span>
        <button
          type="button"
          onClick={onReset}
          className="min-h-[32px] px-2 rounded-md border border-[#2f333d] bg-[#1a1c22] text-[10.5px] text-[#98a0ae] hover:text-[#e85d2a] hover:border-[#e85d2a]/40 flex items-center gap-1 shrink-0"
          title="Reset decorations for this element"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {/* 1. Invert element */}
      <ToggleFeatureRow
        label="Invert element (white on black)"
        enabled={value.invert}
        onToggle={(invert) => onChange({ ...value, invert }, true)}
      />

      {/* 2. Background fill / shade */}
      <ToggleFeatureRow
        label="Background fill / shade"
        enabled={value.background.enabled}
        onToggle={(enabled) => onChange({ ...value, background: { ...value.background, enabled } }, true)}
      >
        <div className="space-y-2 pt-1">
          <div className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Fill pattern</span>
            <div className="grid grid-cols-3 gap-1">
              {FILL_PATTERN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onChange(
                      { ...value, background: { ...value.background, pattern: opt.value as FillPatternKind } },
                      true
                    )
                  }
                  className={`min-h-[34px] px-1.5 rounded-md text-[10.5px] border truncate ${
                    value.background.pattern === opt.value
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <DensityPicker
            label="Shade density"
            grey={value.background.grey}
            onChange={(grey, commit) =>
              onChange({ ...value, background: { ...value.background, grey } }, commit)
            }
          />
        </div>
      </ToggleFeatureRow>

      {/* 3. Overall border */}
      <ToggleFeatureRow
        label="Overall border (4-sided box)"
        enabled={value.border.enabled}
        onToggle={(enabled) => patchBorder({ enabled }, true)}
      >
        <div className="space-y-2 pt-1">
          {/* Per-side toggles */}
          <div className="space-y-1">
            <span className="text-[10.5px] text-[#98a0ae]">Active sides</span>
            <div className="grid grid-cols-5 gap-1.5">
              {([
                ['top', 'T'],
                ['right', 'R'],
                ['bottom', 'B'],
                ['left', 'L'],
              ] as Array<[keyof BorderSides, string]>).map(([side, short]) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => toggleSide(side)}
                  className={`min-h-[36px] rounded-md text-[11px] font-mono border ${
                    sides[side]
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                  }`}
                >
                  {short}
                </button>
              ))}
              <button
                type="button"
                onClick={() => patchBorder({ sides: { ...DEFAULT_BORDER_SIDES } }, true)}
                className={`min-h-[36px] rounded-md text-[10.5px] border ${
                  allSidesOn
                    ? 'bg-[#2a2d36] border-[#454b5a] text-white'
                    : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                }`}
              >
                All
              </button>
            </div>
          </div>

          {/* Corner style + radius */}
          <div className="space-y-1">
            <span className="text-[10.5px] text-[#98a0ae]">Corners</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['square', 'chamfer', 'rounded'] as CornerStyleKind[]).map((cs) => (
                <button
                  key={cs}
                  type="button"
                  onClick={() =>
                    patchBorder(
                      {
                        cornerStyle: cs,
                        radiusDots: cs === 'square' ? 0 : Math.max(4, value.border.radiusDots || 6),
                      },
                      true
                    )
                  }
                  className={`min-h-[34px] rounded-md text-[10.5px] capitalize border ${
                    value.border.cornerStyle === cs
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
                  }`}
                >
                  {cs}
                </button>
              ))}
            </div>
            {value.border.cornerStyle !== 'square' && (
              <label className="space-y-0.5 block pt-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#98a0ae]">Corner size</span>
                  <span className="font-mono text-[#d5d9e2]">{Math.round(value.border.radiusDots)} dots</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={1}
                  value={Math.round(value.border.radiusDots)}
                  onChange={(e) => patchBorder({ radiusDots: Number(e.target.value) }, false)}
                  onPointerUp={() => patchBorder({ radiusDots: Math.round(value.border.radiusDots) }, true)}
                  onTouchEnd={() => patchBorder({ radiusDots: Math.round(value.border.radiusDots) }, true)}
                  className="w-full studio-slider"
                />
              </label>
            )}
          </div>

          <RuleStyleSubControls
            rule={value.border}
            showOffset={false}
            onChange={(patch, commit) => patchBorder(patch, commit)}
          />
        </div>
      </ToggleFeatureRow>

      {/* 4. Vertical left bar */}
      <ToggleFeatureRow
        label="Vertical left accent bar"
        enabled={value.barLeft.enabled}
        onToggle={(enabled) => patchRule('barLeft', { enabled }, true)}
      >
        <RuleStyleSubControls
          rule={value.barLeft}
          onChange={(patch, commit) => patchRule('barLeft', patch, commit)}
        />
      </ToggleFeatureRow>

      {/* 5. Vertical right sidebar */}
      <ToggleFeatureRow
        label="Vertical right sidebar"
        enabled={value.barRight.enabled}
        onToggle={(enabled) => patchRule('barRight', { enabled }, true)}
      >
        <RuleStyleSubControls
          rule={value.barRight}
          onChange={(patch, commit) => patchRule('barRight', patch, commit)}
        />
      </ToggleFeatureRow>

      {/* 6. Horizontal bar before */}
      <ToggleFeatureRow
        label="Horizontal bar before (overline)"
        enabled={value.barBefore.enabled}
        onToggle={(enabled) => patchRule('barBefore', { enabled }, true)}
      >
        <RuleStyleSubControls
          rule={value.barBefore}
          showSpan
          onChange={(patch, commit) => patchRule('barBefore', patch, commit)}
        />
      </ToggleFeatureRow>

      {/* 7. Horizontal bar after */}
      <ToggleFeatureRow
        label="Horizontal bar after (underline)"
        enabled={value.barAfter.enabled}
        onToggle={(enabled) => patchRule('barAfter', { enabled }, true)}
      >
        <RuleStyleSubControls
          rule={value.barAfter}
          showSpan
          onChange={(patch, commit) => patchRule('barAfter', patch, commit)}
        />
      </ToggleFeatureRow>

      {/* 8. Padding / inset (mm) */}
      <div className="rounded border border-[#272a33] bg-[#1b1d23] p-2 space-y-1.5">
        <span className="text-[10px] text-[#98a0ae] font-medium block">Padding / inset (mm)</span>
        <div className="grid grid-cols-4 gap-1.5">
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
            <label key={side} className="space-y-0.5">
              <span className="text-[9px] text-[#7f8796] capitalize block text-center">{side}</span>
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={value.paddingMm[side]}
                onChange={(e) =>
                  onChange(
                    {
                      ...value,
                      paddingMm: {
                        ...value.paddingMm,
                        [side]: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                      },
                    },
                    false
                  )
                }
                onBlur={() => onChange({ ...value }, true)}
                className="studio-input py-0.5 px-1 text-[10px] font-mono tabular-nums text-center"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 9. Outer margin (mm) */}
      <div className="rounded border border-[#272a33] bg-[#1b1d23] p-2 space-y-1.5">
        <span className="text-[10px] text-[#98a0ae] font-medium block">Outer margin (mm)</span>
        <div className="grid grid-cols-2 gap-2">
          {(['top', 'bottom'] as const).map((side) => (
            <label key={side} className="space-y-0.5">
              <span className="text-[9px] text-[#7f8796] capitalize block">{side}</span>
              <input
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={value.marginMm[side]}
                onChange={(e) =>
                  onChange(
                    {
                      ...value,
                      marginMm: {
                        ...value.marginMm,
                        [side]: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                      },
                    },
                    false
                  )
                }
                onBlur={() => onChange({ ...value }, true)}
                className="studio-input py-0.5 px-1.5 text-[10px] font-mono tabular-nums"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
