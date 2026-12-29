import React from 'react';
import { Terminal } from 'lucide-react';
import { LEVEL_BADGE } from '../../../constants/machineConfig';
import type { StudioLogEntry } from '../../../utils/studioLog';
import { formatLogTime } from '../formatters';

export interface RecentActivityCardProps {
  recentLogs: StudioLogEntry[];
  onOpenTerminalTab: () => void;
}

export const RecentActivityCard: React.FC<RecentActivityCardProps> = ({
  recentLogs,
  onOpenTerminalTab,
}) => {
  return (
    <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-[#e85d2a]" />
          <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Recent Activity</h3>
        </div>
        <button
          type="button"
          onClick={onOpenTerminalTab}
          className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
        >
          Open Terminal
        </button>
      </div>

      {recentLogs.length === 0 ? (
        <div className="text-[11px] text-[#6f7787] py-2 font-mono">No recent console events.</div>
      ) : (
        <div className="divide-y divide-[#1e2129] rounded-lg bg-[#0f1014] border border-[#22252d] px-2.5">
          {recentLogs.map((entry) => (
            <div key={entry.id} className="py-1.5 flex items-start gap-2 font-mono text-[10.5px]">
              <span className="text-[#5c6370] tabular-nums shrink-0">{formatLogTime(entry.ts)}</span>
              <span className={`uppercase text-[9px] w-10 shrink-0 ${LEVEL_BADGE[entry.level]}`}>
                {entry.level === 'packet' ? 'pkt' : entry.level}
              </span>
              <span className="text-[#cfd4de] truncate min-w-0">
                {entry.message}
                {entry.detail && <span className="text-[#6f7787]"> · {entry.detail}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
