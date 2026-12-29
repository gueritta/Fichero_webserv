import React from 'react';
import { DOTS_PER_MM, type LabelScene } from '../../types/studio';

export interface SheetEmptyStateProps {
  scene: LabelScene;
}

export const SheetEmptyState: React.FC<SheetEmptyStateProps> = ({ scene }) => (
  <>
    <div className="px-4 py-2.5 border-b border-[#292c34]">
      <div className="text-[11px] font-mono tabular-nums text-[#8e96a6]">
        Empty selection · {scene.label.w}×{scene.label.h} mm
      </div>
      <div className="text-[9.5px] font-mono tabular-nums text-[#6d7585]">
        {Math.round(scene.label.w * DOTS_PER_MM)}×{Math.round(scene.label.h * DOTS_PER_MM)} dots · {DOTS_PER_MM.toFixed(1)} d/mm
      </div>
    </div>
    <div className="p-4 text-[11px] text-[#7f8796]">
      Select an element on the canvas or switch to Layers above. Unpin to auto-hide when deselected.
    </div>
  </>
);
