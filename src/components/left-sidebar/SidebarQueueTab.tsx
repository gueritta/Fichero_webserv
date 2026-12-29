import React from 'react';
import { Repeat, Trash2 } from 'lucide-react';
import type { PrintJob } from '../../types/studio';

export interface SidebarQueueTabProps {
  jobs: PrintJob[];
  onRepeatJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
}

export const SidebarQueueTab: React.FC<SidebarQueueTabProps> = ({
  jobs,
  onRepeatJob,
  onDeleteJob,
  onClearJobs,
}) => {
  return (
    <div className="space-y-3">
      {jobs.length > 0 && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onRepeatJob(jobs[0])}
            className="px-2.5 py-1 rounded bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11px] font-medium flex items-center gap-1"
          >
            <Repeat className="w-3 h-3" /> Repeat last
          </button>
          <button
            type="button"
            onClick={onClearJobs}
            className="text-[11px] text-[#7f8796] hover:text-[#e85d2a]"
          >
            Clear
          </button>
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="py-8 text-center text-[12px] text-[#7f8796]">
          No print or export jobs yet. Open Print Review to stage or export a raster.
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="p-2.5 rounded-lg bg-[#1e2026] border border-[#292c34] space-y-1.5"
            >
              <div className="flex items-center gap-2">
                {job.thumbUrl && (
                  <img
                    src={job.thumbUrl}
                    alt=""
                    className="w-9 h-7 rounded bg-white border border-[#323642] object-contain shrink-0 ink-crisp"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#eceef2] truncate capitalize">
                    {job.mode} · {job.copies} {job.copies === 1 ? 'copy' : 'copies'}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[#7f8796]">
                    {job.widthDots}×{job.heightDots} · D{job.density} S{job.speed}
                  </div>
                </div>
                <button
                  type="button"
                  title="Load this job"
                  onClick={() => onRepeatJob(job)}
                  className="min-w-[36px] min-h-[36px] rounded-lg text-[#98a0ae] hover:text-white hover:bg-[#2a2d36] flex items-center justify-center"
                >
                  <Repeat className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Delete entry"
                  onClick={() => onDeleteJob(job.id)}
                  className="min-w-[36px] min-h-[36px] rounded-lg text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#e85d2a]/10 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[10px] text-[#98a0ae] flex items-center justify-between">
                <span className="truncate">{job.note || job.status}</span>
                <span className="font-mono uppercase text-[9px] text-[#7f8796] ml-2">{job.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
