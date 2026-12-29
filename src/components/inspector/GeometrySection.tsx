import React from 'react';
import { ArrowDownToLine, ArrowUpToLine, RotateCcw, RotateCw } from 'lucide-react';
import type { SceneElement } from '../../types/studio';
import { DEFAULT_STEP_MM } from '../../constants/studioConfig';
import { MmStepperInput, SectionAccordion } from './InspectorPrimitives';

export interface GeometrySectionProps {
  el: SceneElement;
  labelWidthMm: number;
  open: boolean;
  onToggle: () => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
}

export const GeometrySection: React.FC<GeometrySectionProps> = ({
  el,
  labelWidthMm,
  open,
  onToggle,
  onChangeElement,
  onReorderElement,
}) => (
  <SectionAccordion
    title="Geometry & Placement"
    badge={`${el.x},${el.y} mm`}
    open={open}
    onToggle={onToggle}
  >
    <div className="grid grid-cols-2 gap-2">
      <MmStepperInput
        label="X (mm)"
        value={el.x}
        step={DEFAULT_STEP_MM}
        min={el.type === 'ruler' ? -2000 : undefined}
        onChange={(val, commit) => {
          const nextX = val ?? 0;
          if (el.type === 'ruler' && el.matchMediaWidth && Math.abs(nextX) > 0.05) {
            onChangeElement(el.id, { x: nextX, matchMediaWidth: false }, commit, 'Move X');
            return;
          }
          onChangeElement(el.id, { x: nextX }, commit, 'Move X');
        }}
      />
      <MmStepperInput
        label="Y (mm)"
        value={el.y}
        step={DEFAULT_STEP_MM}
        onChange={(val, commit) => onChangeElement(el.id, { y: val ?? 0 }, commit, 'Move Y')}
      />
      <MmStepperInput
        label={el.type === 'ruler' && el.matchMediaWidth ? 'W (mm · dyn)' : 'W (mm)'}
        value={el.w}
        step={DEFAULT_STEP_MM}
        min={el.type === 'ruler' ? 5 : 1}
        max={el.type === 'ruler' ? 2000 : labelWidthMm}
        onChange={(val, commit) => {
          const nextW = Math.max(el.type === 'ruler' ? 5 : 1, val ?? 1);
          if (el.type === 'ruler' && el.matchMediaWidth && Math.abs(nextW - labelWidthMm) > 0.05) {
            onChangeElement(el.id, { w: nextW, matchMediaWidth: false }, commit, 'Resize W');
            return;
          }
          onChangeElement(el.id, { w: nextW }, commit, 'Resize W');
        }}
      />
      <MmStepperInput
        label="H (mm)"
        value={el.h}
        step={DEFAULT_STEP_MM}
        min={0.2}
        placeholder="auto"
        onChange={(val, commit) => onChangeElement(el.id, { h: val }, commit, 'Resize H')}
      />
    </div>

    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] text-[#98a0ae]">
        <span>Rotation (°)</span>
        <span className="font-mono text-[#eceef2]">{el.angle || 0}°</span>
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() =>
            onChangeElement(
              el.id,
              { angle: Math.round(((el.angle || 0) - 90 + 360) % 360) },
              true,
              'Rotate -90°'
            )
          }
          className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> -90°
        </button>
        <button
          type="button"
          onClick={() => onChangeElement(el.id, { angle: 0 }, true, 'Reset angle')}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px]"
        >
          0°
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeElement(
              el.id,
              { angle: Math.round(((el.angle || 0) + 90) % 360) },
              true,
              'Rotate +90°'
            )
          }
          className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] flex items-center justify-center gap-1.5"
        >
          <RotateCw className="w-3.5 h-3.5" /> +90°
        </button>
      </div>
      <input
        type="number"
        step={1}
        value={el.angle || 0}
        onChange={(e) =>
          onChangeElement(el.id, { angle: Number(e.target.value) || 0 }, true, 'Rotate')
        }
        className="studio-input font-mono tabular-nums text-[12px]"
      />
    </div>

    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() => onReorderElement(el.id, 'front')}
        className="min-h-[38px] py-2 px-2 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
      >
        <ArrowUpToLine className="w-3.5 h-3.5" /> Bring front
      </button>
      <button
        type="button"
        onClick={() => onReorderElement(el.id, 'back')}
        className="min-h-[38px] py-2 px-2 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
      >
        <ArrowDownToLine className="w-3.5 h-3.5" /> Send back
      </button>
    </div>
  </SectionAccordion>
);
