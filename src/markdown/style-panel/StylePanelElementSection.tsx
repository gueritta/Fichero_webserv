import React from 'react';
import type { ElementStyleRule, StyleTargetKey, TextAlignKind } from '../types';
import {
  MD_FONT_OPTIONS,
  resetRuleDecoration,
  resolveElementDecoration,
  syncLegacyFromDecoration,
  TARGET_LABELS,
} from '../themes';
import { DecorationControls } from '../DecorationControls';
import { ColorRow, SliderRow } from './StylePanelControls';

export interface StylePanelElementSectionProps {
  target: Exclude<StyleTargetKey, 'container'>;
  rule: ElementStyleRule;
  onUpdate: (patch: Partial<ElementStyleRule>) => void;
}

export const StylePanelElementSection: React.FC<StylePanelElementSectionProps> = ({
  target,
  rule,
  onUpdate,
}) => {
  const deco = resolveElementDecoration(rule, target);
  const shortLabel = TARGET_LABELS.find((t) => t.key === target)?.label ?? target.toUpperCase();

  const applyDeco = (nextDeco: typeof deco) => {
    const synced = syncLegacyFromDecoration(rule, nextDeco);
    onUpdate({
      color: synced.color,
      backgroundColor: synced.backgroundColor,
      paddingX: synced.paddingX,
      paddingY: synced.paddingY,
      marginTop: synced.marginTop,
      marginBottom: synced.marginBottom,
      borderStyle: synced.borderStyle,
      borderWidth: synced.borderWidth,
      borderColor: synced.borderColor,
      borderSides: synced.borderSides,
      borderRadius: synced.borderRadius,
      accentPosition: synced.accentPosition,
      accentWidth: synced.accentWidth,
      accentColor: synced.accentColor,
      decoration: nextDeco,
    });
  };

  return (
    <div className="space-y-4 pt-3 border-t border-[#292c34]">
      {/* Typography */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-medium text-[#eceef2]">Typography</div>
        <label className="block space-y-1">
          <span className="text-[10px] text-[#98a0ae]">Font family</span>
          <select
            value={rule.fontFamily}
            onChange={(e) => onUpdate({ fontFamily: e.target.value })}
            className="studio-input"
          >
            {MD_FONT_OPTIONS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </label>

        <SliderRow
          label="Font size"
          value={rule.fontSize}
          min={9}
          max={54}
          step={0.5}
          unit="px"
          onChange={(fontSize) => onUpdate({ fontSize })}
        />
        <SliderRow
          label="Weight"
          value={rule.fontWeight}
          min={300}
          max={800}
          step={100}
          unit=""
          onChange={(fontWeight) => onUpdate({ fontWeight })}
        />
        <SliderRow
          label="Line height"
          value={rule.lineHeight}
          min={1}
          max={2.4}
          step={0.05}
          unit=""
          onChange={(lineHeight) => onUpdate({ lineHeight })}
        />
        <SliderRow
          label="Letter spacing"
          value={rule.letterSpacing}
          min={-0.06}
          max={0.2}
          step={0.005}
          unit="em"
          onChange={(letterSpacing) => onUpdate({ letterSpacing })}
        />

        <ColorRow
          label="Text color"
          value={rule.color}
          onChange={(color) => onUpdate({ color })}
        />

        <div className="grid grid-cols-4 gap-1">
          {(['left', 'center', 'right', 'justify'] as TextAlignKind[]).map((al) => (
            <button
              key={al}
              type="button"
              onClick={() => onUpdate({ textAlign: al })}
              className={`py-1 rounded text-[11px] capitalize border transition-colors ${
                rule.textAlign === al
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1e2026] border-[#2f333d] text-[#98a0ae] hover:text-white'
              }`}
            >
              {al}
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#1e2026] border border-[#2f333d] text-[11.5px] text-[#eceef2] cursor-pointer hover:bg-[#252831] transition-colors">
          <span className="truncate">Invert (white on black)</span>
          <input
            type="checkbox"
            checked={deco.invert}
            onChange={(e) => applyDeco({ ...deco, invert: e.target.checked })}
            aria-label={`Invert ${shortLabel}`}
            className="accent-[#e85d2a] cursor-pointer shrink-0"
          />
        </label>
      </div>

      {/* Unified Box & Rule Decoration Controls */}
      <div className="space-y-2.5 pt-3 border-t border-[#292c34]">
        <DecorationControls
          value={deco}
          elementLabel={shortLabel}
          hideInvert
          onChange={applyDeco}
          onReset={() => {
            const cleaned = resetRuleDecoration(rule);
            onUpdate(cleaned);
          }}
        />
      </div>
    </div>
  );
};
