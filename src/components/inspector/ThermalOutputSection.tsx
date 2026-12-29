import React from 'react';
import type { CutFeedHint, LabelScene, SceneElement } from '../../types/studio';
import { DOTS_PER_MM, MAX_WIDTH_MM } from '../../types/studio';
import { SectionAccordion } from './InspectorPrimitives';

export interface ThermalOutputSectionProps {
  el: SceneElement;
  scene: LabelScene;
  open: boolean;
  onToggle: () => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
}

export const ThermalOutputSection: React.FC<ThermalOutputSectionProps> = ({
  el,
  scene,
  open,
  onToggle,
  onChangeElement,
}) => (
  <SectionAccordion
    title="Thermal Output"
    badge={`${DOTS_PER_MM.toFixed(1)} d/mm`}
    open={open}
    onToggle={onToggle}
  >
    <div className="p-2 rounded bg-[#111214] border border-[#262932] space-y-1 text-[10px] font-mono text-[#98a0ae]">
      <div className="flex justify-between">
        <span>Active sheet</span>
        <span className="text-[#eceef2]">
          {scene.label.w}×{scene.label.h} mm
        </span>
      </div>
      <div className="flex justify-between">
        <span>Print head</span>
        <span className="text-[#eceef2]">
          ≤ {MAX_WIDTH_MM} mm · {DOTS_PER_MM.toFixed(2)} d/mm
        </span>
      </div>
      <div className="flex justify-between">
        <span>Label dither / density</span>
        <span className="text-[#eceef2]">
          {scene.dither} · D{scene.density} S{scene.speed}
        </span>
      </div>
    </div>

    <label className="block space-y-1">
      <span className="text-[10px] text-[#98a0ae]">Cut / feed hint</span>
      <select
        value={el.cutFeedHint || 'none'}
        onChange={(e) =>
          onChangeElement(
            el.id,
            { cutFeedHint: e.target.value as CutFeedHint },
            true,
            'Cut/feed hint'
          )
        }
        className="studio-input text-[11px]"
      >
        <option value="none">None (continuous feed)</option>
        <option value="cut">Cut after element</option>
        <option value="perforate">Perforate guide</option>
        <option value="feed">Extra feed margin</option>
      </select>
    </label>

    {el.type === 'barcode' && (
      <div className="text-[10px] text-[#98a0ae] bg-[#1a1c22] border border-[#272a33] rounded p-2">
        Keep ≥ 1.5 mm quiet zone around edges, ≥ 18 mm width for 1D codes, and ≥ 12 mm for QR codes for reliable optical scans.
      </div>
    )}
  </SectionAccordion>
);
