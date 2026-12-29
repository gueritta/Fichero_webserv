import React from 'react';
import { ListOrdered, Pencil, Trash2 } from 'lucide-react';
import type { PrintJob } from '../../../types/studio';

export interface UpcomingQueueCardProps {
  upcomingQueue: PrintJob[];
  totalJobCount: number;
  onOpenQueueTab: () => void;
  onEditJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
}

export const UpcomingQueueCard: React.FC<UpcomingQueueCardProps> = ({
  upcomingQueue,
  totalJobCount,
  onOpenQueueTab,
  onEditJob,
  onDeleteJob,
}) => {
  return (
    <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-4 h-4 text-[#e85d2a]" />
          <h3 className="text-[13px] font-semibold text-[#eceef2]">Upcoming Queue</h3>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#262932] text-[#cfd4de]">
            {upcomingQueue.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenQueueTab}
          className="text-[11px] text-[#98a0ae] hover:text-white underline underline-offset-2"
        >
          All ({totalJobCount})
        </button>
      </div>

      {upcomingQueue.length === 0 ? (
        <div className="py-6 text-center text-[11.5px] text-[#7f8796] border border-dashed border-[#262932] rounded-lg">
          No staged jobs waiting.
        </div>
      ) : (
        <div className="space-y-2">
          {upcomingQueue.map((job, idx) => (
            <div
              key={job.id}
              className="p-2.5 rounded-lg bg-[#191b22] border border-[#272a34] flex items-center gap-2.5"
            >
              <span className="font-mono text-[10px] text-[#7f8796] w-5 text-center shrink-0">
                #{idx + 1}
              </span>
              {job.thumbUrl && (
                <img
                  src={job.thumbUrl}
                  alt=""
                  className="w-10 h-8 rounded bg-white border border-[#323642] object-contain shrink-0 ink-crisp"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-medium text-[#eceef2] truncate capitalize">
                  {job.labelName} · {job.copies}×
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#8e96a6] truncate">
                  {job.widthDots}×{job.heightDots}
                  {job.dpi ? ` · ${job.dpi} DPI` : ''} · D{job.density}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEditJob(job)}
                className="px-2 py-1 rounded-md bg-[#262932] hover:bg-[#e85d2a] text-[#eceef2] hover:text-white text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
              >
                <Pencil className="w-3 h-3" />
                Edit
              </button>
              <button
                type="button"
                title="Remove from queue"
                aria-label="Remove from queue"
                onClick={() => onDeleteJob(job.id)}
                className="p-1 rounded-md text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#262932] transition-colors shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
