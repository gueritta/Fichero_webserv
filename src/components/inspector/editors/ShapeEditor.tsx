import React from 'react';
import type { SceneElement, ShapeDash, ShapeElement } from '../../../types/studio';
import { SHAPE_DASH_OPTIONS } from '../../../constants/studioConfig';

export interface ShapeEditorProps {
  el: ShapeElement;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
}

export const ShapeEditor: React.FC<ShapeEditorProps> = ({ el: s, onChangeElement }) => {
  const activeDash: ShapeDash = s.dash ?? (s.dashed ? 'dashed' : 'solid');
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Stroke (mm)</span>
          <input
            type="number"
            step={0.1}
            min={0.1}
            max={5}
            value={s.stroke}
            onChange={(e) =>
              onChangeElement(
                s.id,
                { stroke: Math.max(0.1, Number(e.target.value) || 0.3) },
                true,
                'Change stroke'
              )
            }
            className="studio-input font-mono tabular-nums"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Line style</span>
          <select
            value={activeDash}
            onChange={(e) => {
              const dash = e.target.value as ShapeDash;
              onChangeElement(
                s.id,
                { dash, dashed: dash === 'dashed' },
                true,
                'Shape line style'
              );
            }}
            className="studio-input text-[11px] capitalize"
          >
            {SHAPE_DASH_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        {s.kind === 'rect' && (
          <label className="space-y-0.5 col-span-2">
            <span className="text-[10px] text-[#98a0ae]">Corner radius (mm)</span>
            <input
              type="number"
              step={0.2}
              min={0}
              max={12}
              value={s.radius ?? 0}
              onChange={(e) =>
                onChangeElement(
                  s.id,
                  { radius: Math.max(0, Number(e.target.value) || 0) },
                  true,
                  'Corner radius'
                )
              }
              className="studio-input font-mono tabular-nums"
            />
          </label>
        )}
      </div>
      {s.kind !== 'line' && (
        <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(s.fill)}
            onChange={(e) =>
              onChangeElement(s.id, { fill: e.target.checked }, true, 'Toggle fill')
            }
            className="accent-[#e85d2a]"
          />
          Filled solid shape
        </label>
      )}
    </div>
  );
};
