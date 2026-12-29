import React from 'react';
import { Pencil, Repeat, Trash2 } from 'lucide-react';
import type { PrintJob } from '../../types/studio';

export interface TopPanelQueueTabProps {
  jobs: PrintJob[];
  onRepeatJob: (job: PrintJob) => void;
  onEditJob?: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
}

const STATUS_BADGE: Record<PrintJob['status'], string> = {
  queued: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  printing: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  paused: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  sent: 'bg-[#262932] text-[#cfd4de] border-[#343844]',
  exported: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  aborted: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  failed: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export const TopPanelQueueTab: React.FC<TopPanelQueueTabProps> = ({
  jobs,
  onRepeatJob,
  onEditJob,
  onDeleteJob,
  onClearJobs,
}) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-[#141519]">
      <div className="space-y-3">
        {jobs.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onRepeatJob(jobs[0])}
              className="px-2.5 py-1.5 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11px] font-medium flex items-center gap-1.5"
            >
              <Repeat className="w-3 h-3" /> Repeat last
            </button>
            <button
              type="button"
              onClick={onClearJobs}
              className="text-[11px] text-[#7f8796] hover:text-[#e85d2a]"
            >
              Clear queue
            </button>
          </div>
        )}
        {jobs.length === 0 ? (
          <div className="py-8 text-center text-[12px] text-[#7f8796]">
            No print or export jobs yet. Click Print to stage or export a raster.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="p-3 rounded-xl bg-[#1c1e24] border border-[#292c34] space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  {job.thumbUrl && (
                    <img
                      src={job.thumbUrl}
                      alt=""
                      className="w-11 h-9 rounded-md bg-white border border-[#323642] object-contain shrink-0 ink-crisp"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11.5px] font-medium text-[#eceef2] truncate capitalize">
                        {job.labelName} · {job.mode}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-[#8e96a6] truncate">
                      {job.copies} {job.copies === 1 ? 'copy' : 'copies'} · {job.widthDots}×{job.heightDots}
                      {job.dpi ? ` · ${job.dpi} DPI` : ''} · D{job.density} S{job.speed}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#262932]">
                  <span className="text-[10px] text-[#98a0ae] truncate min-w-0">
                    {job.note || job.status}
                  </span>
                  <span
                    className={`shrink-0 font-mono uppercase text-[9px] px-1.5 py-0.5 rounded border ${STATUS_BADGE[job.status]}`}
                  >
                    {job.status}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  {onEditJob && (
                    <button
                      type="button"
                      onClick={() => onEditJob(job)}
                      className="px-2 py-1 rounded-md bg-[#262932] hover:bg-[#323642] text-[#eceef2] text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    title="Repeat job"
                    onClick={() => onRepeatJob(job)}
                    className="px-2 py-1 rounded-md bg-[#262932] hover:bg-[#323642] text-[#cfd4de] hover:text-white text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Repeat className="w-3 h-3" />
                    Repeat
                  </button>
                  <button
                    type="button"
                    title="Delete job"
                    aria-label="Delete job"
                    onClick={() => onDeleteJob(job.id)}
                    className="p-1.5 rounded-md text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#262932] transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
