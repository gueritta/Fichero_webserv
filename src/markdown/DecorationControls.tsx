import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  FILL_PATTERN_OPTIONS,
  type BorderDecorationStyle,
  type ElementDecoration,
  type FillPatternKind,
  type RuleDecorationStyle,
} from './types';
import { DensityPicker } from './decoration/DensityPicker';
import { RuleStyleSubControls } from './decoration/RuleStyleSubControls';
import { ToggleFeatureRow } from './decoration/ToggleFeatureRow';
import { DecorationBorderSection } from './decoration/DecorationBorderSection';
import { DecorationSpacingControls } from './decoration/DecorationSpacingControls';

interface DecorationControlsProps {
  value: ElementDecoration;
  onChange: (next: ElementDecoration, commit?: boolean) => void;
  onReset: () => void;
  elementLabel?: string;
  hideInvert?: boolean;
}

/**
 * Reusable, composable Box & Rule Decoration panel bound to any `.md` sub-element.
 * Top-level elements keep the box style while all decoration sub-elements render as a nested tree.
 */
export const DecorationControls: React.FC<DecorationControlsProps> = ({
  value,
  onChange,
  onReset,
  elementLabel,
  hideInvert = false,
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
    <div className="space-y-1.5 min-w-0">
      {/* Single-line header: Reset NEVER wraps */}
      <div className="flex items-center justify-between gap-2 min-w-0 flex-nowrap">
        <span className="text-[10.5px] font-medium text-[#eceef2] min-w-0 truncate">
          Decorations{elementLabel ? ` · ${elementLabel}` : ''}
          {activeCount > 0 && (
            <span className="ml-1 text-[9.5px] font-mono text-[#e85d2a]">({activeCount})</span>
          )}
        </span>
        <button
          type="button"
          onClick={onReset}
          className="h-[26px] px-2 rounded-md border border-[#2f333d] bg-[#1a1c22] text-[10px] text-[#98a0ae] hover:text-[#e85d2a] hover:border-[#e85d2a]/40 flex items-center gap-1 shrink-0 whitespace-nowrap"
          title="Reset decorations for this element"
        >
          <RotateCcw className="w-3 h-3 shrink-0" />
          <span>Reset</span>
        </button>
      </div>

      {/* Nested tree of decoration sub-elements */}
      <div className="ml-1.5 pl-2.5 border-l border-[#2e323d] space-y-0.5 min-w-0">
        {/* 1. Invert element (omitted when surfaced directly in parent role panel) */}
        {!hideInvert && (
          <ToggleFeatureRow
            label="Invert (white on black)"
            enabled={value.invert}
            onToggle={(invert) => onChange({ ...value, invert }, true)}
          />
        )}

        {/* 2. Background fill / shade */}
        <ToggleFeatureRow
          label="Background fill / shade"
          enabled={value.background.enabled}
          onToggle={(enabled) => onChange({ ...value, background: { ...value.background, enabled } }, true)}
        >
          <div className="space-y-2 py-1 min-w-0">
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
                    className={`min-h-[30px] px-1 rounded-md text-[10px] border truncate ${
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
          label="Overall border (box)"
          enabled={value.border.enabled}
          onToggle={(enabled) => patchBorder({ enabled }, true)}
        >
          <DecorationBorderSection border={value.border} onPatchBorder={patchBorder} />
        </ToggleFeatureRow>

        {/* 4. Vertical left bar */}
        <ToggleFeatureRow
          label="Left accent bar"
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
          label="Right sidebar bar"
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
          label="Bar before (overline)"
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
          label="Bar after (underline)"
          enabled={value.barAfter.enabled}
          onToggle={(enabled) => patchRule('barAfter', { enabled }, true)}
        >
          <RuleStyleSubControls
            rule={value.barAfter}
            showSpan
            onChange={(patch, commit) => patchRule('barAfter', patch, commit)}
          />
        </ToggleFeatureRow>

        {/* 8–9. Padding & Outer margin (tree leaves) */}
        <DecorationSpacingControls value={value} onChange={onChange} />
      </div>
    </div>
  );
};
