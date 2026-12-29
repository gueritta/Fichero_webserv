import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { DITHER_MODELS } from '../../../engine/thermal/dithering';
import type { DitherMode } from '../../../types/studio';

export interface DitherSettingCardProps {
  defaultDither: DitherMode;
  sceneDither: DitherMode;
  onChangeDefaultDither: (mode: DitherMode) => void;
}

export const DitherSettingCard: React.FC<DitherSettingCardProps> = ({
  defaultDither,
  sceneDither,
  onChangeDefaultDither,
}) => {
  const selectedMeta = DITHER_MODELS.find((m) => m.id === defaultDither);
  const differsFromScene = sceneDither !== defaultDither;

  return (
    <section className="rounded-xl bg-[#1c1e24] border border-[#292c34] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-[#e85d2a] shrink-0" />
        <div className="min-w-0">
          <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Imaging &amp; Dithering</h3>
          <p className="text-[11px] text-[#8e96a6]">
            Default halftone / dithering algorithm for labels and elements set to inherit.
          </p>
        </div>
      </div>

      <label className="block space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#c5cbd6] font-medium">Default dither model</span>
          {differsFromScene && (
            <span className="text-[10px] font-mono text-amber-400">
              Active label uses {sceneDither}
            </span>
          )}
        </div>
        <select
          value={defaultDither}
          onChange={(e) => onChangeDefaultDither(e.target.value as DitherMode)}
          className="studio-input text-[12px]"
        >
          {DITHER_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} — {m.shortDesc}
            </option>
          ))}
        </select>
      </label>

      {selectedMeta && (
        <div className="rounded-lg bg-[#111214] border border-[#262932] px-3 py-2 text-[11px] text-[#98a0ae]">
          <span className="text-[#eceef2] font-medium">{selectedMeta.label}:</span>{' '}
          {selectedMeta.shortDesc}. Individual images and SVGs can still override this model in the Inspector.
        </div>
      )}
    </section>
  );
};
