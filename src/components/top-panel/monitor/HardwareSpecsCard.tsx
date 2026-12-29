import React from 'react';
import { Cpu } from 'lucide-react';

export interface HardwareSpecsCardProps {
  model: string | null;
  firmware: string | null;
  serial: string | null;
  shutTimeMin: number | null;
  onConfigure: () => void;
}

export const HardwareSpecsCard: React.FC<HardwareSpecsCardProps> = ({
  model,
  firmware,
  serial,
  shutTimeMin,
  onConfigure,
}) => {
  return (
    <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#8e96a6]" />
          <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Hardware Info</h3>
        </div>
        <button
          type="button"
          onClick={onConfigure}
          className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
        >
          Configure
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
          <div className="text-[9.5px] text-[#6f7787]">Model</div>
          <div className="font-mono text-[#eceef2] truncate">{model || '—'}</div>
        </div>
        <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
          <div className="text-[9.5px] text-[#6f7787]">Firmware</div>
          <div className="font-mono text-[#eceef2] truncate">{firmware || '—'}</div>
        </div>
        <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
          <div className="text-[9.5px] text-[#6f7787]">Serial</div>
          <div className="font-mono text-[#eceef2] truncate">{serial || '—'}</div>
        </div>
        <div className="p-2 rounded-lg bg-[#101115] border border-[#22252d]">
          <div className="text-[9.5px] text-[#6f7787]">Auto shut-off</div>
          <div className="font-mono tabular-nums text-[#eceef2]">
            {shutTimeMin !== null ? `${shutTimeMin} min` : '—'}
          </div>
        </div>
      </div>
    </section>
  );
};
