import React from 'react';
import {
  LINE_PATTERN_OPTIONS,
  type BarAlignKind,
  type BarSpanKind,
  type LineCapKind,
  type LinePatternStyle,
  type RuleDecorationStyle,
} from '../types';
import { DensityPicker } from './DensityPicker';

export interface RuleStyleSubControlsProps {
  rule: RuleDecorationStyle;
  showSpan?: boolean;
  showOffset?: boolean;
  onChange: (patch: Partial<RuleDecorationStyle>, commit?: boolean) => void;
}

/** Shared unified stroke sub-controls used identically by Border and all 4 Bars. */
export const RuleStyleSubControls: React.FC<RuleStyleSubControlsProps> = ({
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
    <div className="space-y-2 py-1 min-w-0">
      {/* Line style */}
      <div className="space-y-1 min-w-0">
        <span className="text-[10px] text-[#98a0ae]">Line style</span>
        <div className="grid grid-cols-3 gap-1 min-w-0">
          {LINE_PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange({ style: opt.value as LinePatternStyle }, true)}
              className={`min-w-0 min-h-[30px] px-1 rounded-md text-[10px] border truncate transition-colors ${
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
              onBlur={() =>
                onChange(
                  { dash: [Math.max(1, Math.round(rule.dash?.[0] ?? 4)), Math.max(1, Math.round(rule.dash?.[1] ?? 2))] },
                  true
                )
              }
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
              onBlur={() =>
                onChange(
                  { dash: [Math.max(1, Math.round(rule.dash?.[0] ?? 4)), Math.max(1, Math.round(rule.dash?.[1] ?? 2))] },
                  true
                )
              }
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
      <div className="space-y-1 min-w-0">
        <span className="text-[10px] text-[#98a0ae]">End cap</span>
        <div className="grid grid-cols-3 gap-1 min-w-0">
          {(['flat', 'square', 'rounded'] as LineCapKind[]).map((cap) => (
            <button
              key={cap}
              type="button"
              onClick={() => onChange({ cap }, true)}
              className={`min-w-0 min-h-[28px] px-1 rounded-md text-[10px] capitalize border truncate ${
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
        <div className="space-y-1.5 pt-1 border-t border-[#262932] min-w-0">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] text-[#98a0ae]">Width span</span>
            <div className="grid grid-cols-3 gap-1 min-w-0">
              {(['full', 'content', 'custom'] as BarSpanKind[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onChange({ span: sp }, true)}
                  className={`min-w-0 min-h-[28px] px-1 rounded-md text-[10px] capitalize border truncate ${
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
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] text-[#98a0ae] shrink-0">Span %</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={rule.spanPercent ?? 60}
                onChange={(e) => onChange({ spanPercent: Number(e.target.value) }, false)}
                onPointerUp={() => onChange({ spanPercent: rule.spanPercent ?? 60 }, true)}
                onTouchEnd={() => onChange({ spanPercent: rule.spanPercent ?? 60 }, true)}
                className="flex-1 min-w-0 studio-slider"
              />
              <span className="text-[10px] font-mono text-[#d5d9e2] w-8 text-right shrink-0">
                {rule.spanPercent ?? 60}%
              </span>
            </div>
          )}

          {rule.span && rule.span !== 'full' && (
            <div className="space-y-1 min-w-0">
              <span className="text-[10px] text-[#98a0ae]">Bar align</span>
              <div className="grid grid-cols-3 gap-1 min-w-0">
                {(['left', 'center', 'right'] as BarAlignKind[]).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => onChange({ spanAlign: al }, true)}
                    className={`min-w-0 min-h-[28px] px-1 rounded-md text-[10px] capitalize border truncate ${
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
