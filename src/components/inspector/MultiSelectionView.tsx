import React from 'react';
import type { SceneElement } from '../../types/studio';

export interface MultiSelectionViewProps {
  elements: SceneElement[];
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onDeleteElement: (id: string) => void;
}

export const MultiSelectionView: React.FC<MultiSelectionViewProps> = ({
  elements,
  onChangeElement,
  onCenterElement,
  onDeleteElement,
}) => {
  const allLocked = elements.every((x) => x.locked);
  const anyLocked = elements.some((x) => x.locked);
  const allInvert = elements.every((x) => x.invert);
  const anyInvert = elements.some((x) => x.invert);
  const lockStateLabel = allLocked ? 'All locked' : anyLocked ? 'Mixed' : 'Unlocked';
  const invertStateLabel = allInvert ? 'All inverted' : anyInvert ? 'Mixed' : 'Normal';

  return (
    <>
      <div className="px-4 py-3 border-b border-[#292c34]">
        <h2 className="text-[13px] font-semibold text-[#eceef2]">
          {elements.length} elements selected
        </h2>
        <p className="text-[10px] font-mono text-[#7f8796]">
          Shared batch controls · mixed states indicated
        </p>
      </div>
      <div className="p-3 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => elements.forEach((x) => onCenterElement(x.id, 'h'))}
            className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
          >
            Center H
          </button>
          <button
            type="button"
            onClick={() =>
              elements.forEach((x) => onChangeElement(x.id, { invert: !allInvert }, true, 'Batch invert'))
            }
            className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
          >
            Invert ({invertStateLabel})
          </button>
          <button
            type="button"
            onClick={() =>
              elements.forEach((x) => onChangeElement(x.id, { locked: !allLocked }, true, 'Batch lock'))
            }
            className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
          >
            Lock ({lockStateLabel})
          </button>
          <button
            type="button"
            onClick={() => elements.forEach((x) => onDeleteElement(x.id))}
            className="px-2 py-1 rounded bg-[#e85d2a]/15 hover:bg-[#e85d2a]/25 border border-[#e85d2a]/40 text-[10.5px] text-[#f59d7a]"
          >
            Delete all
          </button>
        </div>
        <div className="text-[10px] text-[#7f8796] pt-1">
          Select a single element to edit Content/Data, exact dots geometry, and Thermal Output overrides.
        </div>
      </div>
    </>
  );
};
