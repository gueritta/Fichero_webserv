import React from 'react';
import {
  DEFAULT_BORDER_SIDES,
  type BorderDecorationStyle,
  type BorderSides,
  type CornerStyleKind,
} from '../types';
import { RuleStyleSubControls } from './RuleStyleSubControls';

export interface DecorationBorderSectionProps {
  border: BorderDecorationStyle;
  onPatchBorder: (patch: Partial<BorderDecorationStyle>, commit?: boolean) => void;
}

export const DecorationBorderSection: React.FC<DecorationBorderSectionProps> = ({
  border,
  onPatchBorder,
}) => {
  const sides: BorderSides = border.sides
    ? { ...DEFAULT_BORDER_SIDES, ...border.sides }
    : { ...DEFAULT_BORDER_SIDES };

  const toggleSide = (side: keyof BorderSides) => {
    onPatchBorder({ sides: { ...sides, [side]: !sides[side] } }, true);
  };

  const allSidesOn = sides.top && sides.right && sides.bottom && sides.left;

  return (
    <div className="space-y-2 py-1 min-w-0">
      {/* Per-side toggles */}
      <div className="space-y-1 min-w-0">
        <span className="text-[10px] text-[#98a0ae]">Active sides</span>
        <div className="grid grid-cols-5 gap-1 min-w-0">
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
              className={`min-w-0 min-h-[30px] rounded-md text-[10.5px] font-mono border ${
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
            onClick={() => onPatchBorder({ sides: { ...DEFAULT_BORDER_SIDES } }, true)}
            className={`min-w-0 min-h-[30px] rounded-md text-[10px] border ${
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
      <div className="space-y-1 min-w-0">
        <span className="text-[10px] text-[#98a0ae]">Corners</span>
        <div className="grid grid-cols-3 gap-1 min-w-0">
          {(['square', 'chamfer', 'rounded'] as CornerStyleKind[]).map((cs) => (
            <button
              key={cs}
              type="button"
              onClick={() =>
                onPatchBorder(
                  {
                    cornerStyle: cs,
                    radiusDots: cs === 'square' ? 0 : Math.max(4, border.radiusDots || 6),
                  },
                  true
                )
              }
              className={`min-w-0 min-h-[30px] rounded-md text-[10px] capitalize border truncate ${
                border.cornerStyle === cs
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1a1c22] border-[#2f333d] text-[#98a0ae] hover:text-white'
              }`}
            >
              {cs}
            </button>
          ))}
        </div>
        {border.cornerStyle !== 'square' && (
          <label className="space-y-0.5 block pt-0.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#98a0ae]">Corner size</span>
              <span className="font-mono text-[#d5d9e2]">{Math.round(border.radiusDots)} dots</span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              step={1}
              value={Math.round(border.radiusDots)}
              onChange={(e) => onPatchBorder({ radiusDots: Number(e.target.value) }, false)}
              onPointerUp={() => onPatchBorder({ radiusDots: Math.round(border.radiusDots) }, true)}
              onTouchEnd={() => onPatchBorder({ radiusDots: Math.round(border.radiusDots) }, true)}
              className="w-full studio-slider"
            />
          </label>
        )}
      </div>

      <RuleStyleSubControls
        rule={border}
        showOffset={false}
        onChange={(patch, commit) => onPatchBorder(patch, commit)}
      />
    </div>
  );
};
