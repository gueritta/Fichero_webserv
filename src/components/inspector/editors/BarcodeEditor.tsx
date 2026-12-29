import React from 'react';
import type { BarcodeElement, BarcodeFormat, SceneElement } from '../../../types/studio';
import { BARCODE_FORMATS } from '../../../constants/studioConfig';

export interface BarcodeEditorProps {
  el: BarcodeElement;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
}

export const BarcodeEditor: React.FC<BarcodeEditorProps> = ({ el: b, onChangeElement }) => (
  <div className="space-y-2.5">
    <label className="block space-y-1">
      <span className="text-[10px] text-[#98a0ae]">Encoded data</span>
      <input
        type="text"
        value={b.data}
        onChange={(e) => onChangeElement(b.id, { data: e.target.value }, true, 'Edit barcode')}
        className="studio-input font-mono"
      />
    </label>
    <label className="block space-y-1">
      <span className="text-[10px] text-[#98a0ae]">Symbology format</span>
      <select
        value={b.format}
        onChange={(e) =>
          onChangeElement(
            b.id,
            { format: e.target.value as BarcodeFormat },
            true,
            'Change barcode format'
          )
        }
        className="studio-input font-mono"
      >
        {BARCODE_FORMATS.map((f) => (
          <option key={f} value={f}>
            {f.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
    {b.format !== 'qr' && (
      <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
        <input
          type="checkbox"
          checked={b.showText !== false}
          onChange={(e) =>
            onChangeElement(b.id, { showText: e.target.checked }, true, 'Toggle barcode text')
          }
          className="accent-[#e85d2a]"
        />
        Show human-readable digits
      </label>
    )}
  </div>
);
