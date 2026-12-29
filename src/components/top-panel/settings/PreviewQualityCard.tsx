import React from 'react';
import { Monitor } from 'lucide-react';
import type { PreviewQuality } from '../../../types/studio';
import { PREVIEW_QUALITY_PRESETS } from '../../../utils/storage';

export interface PreviewQualityCardProps {
  previewQuality: PreviewQuality;
  onChangePreviewQuality: (quality: PreviewQuality) => void;
}

export const PreviewQualityCard: React.FC<PreviewQualityCardProps> = ({
  previewQuality,
  onChangePreviewQuality,
}) => {
  return (
    <section className="rounded-xl bg-[#1c1e24] border border-[#292c34] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Monitor className="w-4 h-4 text-[#e85d2a] shrink-0" />
        <div className="min-w-0">
          <h3 className="text-[12.5px] font-semibold text-[#eceef2]">
            Workspace Preview Quality
          </h3>
          <p className="text-[11px] text-[#8e96a6]">
            Resolution of the live on-canvas thermal ink preview (does not reduce export or print DPI).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {PREVIEW_QUALITY_PRESETS.map((opt) => {
          const active = previewQuality === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangePreviewQuality(opt.id)}
              className={`p-2.5 rounded-lg border text-left transition-colors ${
                active
                  ? 'bg-[#e85d2a]/15 border-[#e85d2a]/70 text-white'
                  : 'bg-[#111214] border-[#262932] text-[#c5cbd6] hover:border-[#3b404d]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[12px] font-semibold">{opt.label}</span>
                <span className="text-[10px] font-mono tabular-nums text-[#98a0ae]">
                  ~{opt.approxDpi}
                </span>
              </div>
              <div className="text-[10px] font-mono tabular-nums text-[#7f8796] mt-0.5">
                {opt.settledScale}× settled
              </div>
              <div className="text-[10px] text-[#8e96a6] mt-1 leading-tight">{opt.desc}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
