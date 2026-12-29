import React from 'react';
import type { ElementDecoration } from '../types';

export interface DecorationSpacingControlsProps {
  value: ElementDecoration;
  onChange: (next: ElementDecoration, commit?: boolean) => void;
}

export const DecorationSpacingControls: React.FC<DecorationSpacingControlsProps> = ({
  value,
  onChange,
}) => (
  <>
    {/* Padding / inset (mm) — nested tree leaf */}
    <div className="relative pt-1.5 pb-1 pl-1.5 pr-0.5 space-y-1 min-w-0">
      <span
        aria-hidden="true"
        className="absolute -left-2.5 top-[15px] w-2 h-px bg-[#2e323d] pointer-events-none"
      />
      <span className="text-[10px] text-[#98a0ae] font-medium block">Padding / inset (mm)</span>
      <div className="grid grid-cols-4 gap-1 min-w-0">
        {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
          <label key={side} className="space-y-0.5 min-w-0">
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
              className="studio-input w-full min-w-0 py-0.5 px-1 text-[10px] font-mono tabular-nums text-center"
            />
          </label>
        ))}
      </div>
    </div>

    {/* Outer margin (mm) — nested tree leaf */}
    <div className="relative pt-1 pb-1 pl-1.5 pr-0.5 space-y-1 min-w-0">
      <span
        aria-hidden="true"
        className="absolute -left-2.5 top-[13px] w-2 h-px bg-[#2e323d] pointer-events-none"
      />
      <span className="text-[10px] text-[#98a0ae] font-medium block">Outer margin (mm)</span>
      <div className="grid grid-cols-2 gap-1.5 min-w-0">
        {(['top', 'bottom'] as const).map((side) => (
          <label key={side} className="space-y-0.5 min-w-0">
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
              className="studio-input w-full min-w-0 py-0.5 px-1.5 text-[10px] font-mono tabular-nums"
            />
          </label>
        ))}
      </div>
    </div>
  </>
);
