import React from 'react';
import { Repeat, Trash2 } from 'lucide-react';
import type { PrintJob } from '../../types/studio';

export interface TopPanelQueueTabProps {
  jobs: PrintJob[];
  onRepeatJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
}

export const TopPanelQueueTab: React.FC<TopPanelQueueTabProps> = ({
  jobs,
  onRepeatJob,
  onDeleteJob,
  onClearJobs,
}) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 bg-[#141519]">
      <div className="space-y-2.5">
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
              Clear queue
            </button>
          </div>
        )}
        {jobs.length === 0 ? (
          <div className="py-6 text-center text-[12px] text-[#7f8796]">
            No print or export jobs yet. Click Print to stage or export a raster.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="p-2.5 rounded-lg bg-[#1c1e24] border border-[#292c34] space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  {job.thumbUrl && (
                    <img
                      src={job.thumbUrl}
                      alt=""
                      className="w-10 h-8 rounded bg-white border border-[#323642] object-contain shrink-0 ink-crisp"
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
                    title="Repeat job"
                    onClick={() => onRepeatJob(job)}
                    className="p-1 rounded text-[#98a0ae] hover:text-white hover:bg-[#2a2d36]"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete job"
                    onClick={() => onDeleteJob(job.id)}
                    className="p-1 rounded text-[#7f8796] hover:text-[#e85d2a]"
                  >
                    <Trash2 className="w-3 h-3" />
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
    </div>
  );
};
