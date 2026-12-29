import React from 'react';
import { Activity, Ban, CheckCircle2, Clock, Layers, Pause, Pencil, Play } from 'lucide-react';
import type { PrintJob } from '../../../types/studio';
import { formatBytes, formatElapsed } from '../formatters';

export interface ActiveJobConsoleProps {
  activeJob: PrintJob | null;
  activeJobElapsedSec: number;
  onPauseResumeJob: (id: string) => void;
  onAbortJob: (id: string) => void;
  onAbortAndEditJob: (id: string) => void;
  onDismissActiveJob: (id: string) => void;
}

export const ActiveJobConsole: React.FC<ActiveJobConsoleProps> = ({
  activeJob,
  activeJobElapsedSec,
  onPauseResumeJob,
  onAbortJob,
  onAbortAndEditJob,
  onDismissActiveJob,
}) => {
  const isPaused = activeJob?.status === 'paused';

  return (
    <section className="p-4 rounded-xl bg-[#141519] border border-[#242731] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity
            className={`w-4 h-4 shrink-0 ${activeJob ? 'text-[#e85d2a]' : 'text-[#7f8796]'}`}
          />
          <h3 className="text-[13px] font-semibold text-[#eceef2] truncate">
            {activeJob ? `Active Job · ${activeJob.labelName}` : 'Print Job Console'}
          </h3>
        </div>
        {activeJob ? (
          <span
            className={`shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono uppercase text-[9.5px] ${
              isPaused
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            }`}
          >
            <Clock className="w-2.5 h-2.5" />
            {isPaused ? 'Paused' : 'Printing'} · {formatElapsed(activeJobElapsedSec)}
          </span>
        ) : (
          <span className="text-[10.5px] font-mono uppercase text-[#6f7787]">Standby</span>
        )}
      </div>

      {activeJob ? (
        <>
          <div className="flex items-start gap-3.5">
            {activeJob.thumbUrl && (
              <div className="p-1.5 rounded-lg bg-white border border-[#343844] shrink-0 shadow-sm">
                <img
                  src={activeJob.thumbUrl}
                  alt=""
                  className="w-24 h-20 object-contain ink-crisp"
                />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#cfd4de]">
                <span className="capitalize inline-flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-[#8e96a6]" />
                  {activeJob.mode} · {activeJob.copies}{' '}
                  {activeJob.copies === 1 ? 'copy' : 'copies'}
                </span>
                <span className="font-mono text-[#8e96a6]">
                  {activeJob.widthDots}×{activeJob.heightDots} dots
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-[#22252e] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isPaused
                        ? 'w-2/3 bg-amber-400/85'
                        : 'w-full bg-gradient-to-r from-[#e85d2a] via-amber-400 to-[#e85d2a] animate-pulse'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-[#8e96a6] leading-snug">
                  {activeJob.note ||
                    (isPaused
                      ? 'Paused locally in Live Monitor.'
                      : 'Job dispatched — monitoring active session.')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Output DPI</div>
              <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                {activeJob.dpi ? `${activeJob.dpi} DPI` : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Pages</div>
              <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                {activeJob.pages ?? activeJob.copies}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Payload</div>
              <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                {formatBytes(activeJob.totalBytes)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d]">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Heat / Speed</div>
              <div className="font-mono tabular-nums text-[#eceef2] mt-0.5">
                D{activeJob.density} / S{activeJob.speed}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d] col-span-2">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Dither Mode</div>
              <div className="font-mono text-[#eceef2] capitalize mt-0.5 truncate">
                {activeJob.dither || '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101115] border border-[#22252d] col-span-2">
              <div className="text-[9.5px] uppercase text-[#6f7787]">Transport</div>
              <div className="font-mono text-[#eceef2] mt-0.5">
                {activeJob.transport === 'webble'
                  ? 'Web Bluetooth'
                  : activeJob.transport === 'bridge'
                  ? 'HTTP / WiFi bridge'
                  : 'Local'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#22252d]">
            <button
              type="button"
              onClick={() => onPauseResumeJob(activeJob.id)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#262932] hover:bg-[#323642] text-[#eceef2] text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              {isPaused ? (
                <Play className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Pause className="w-3.5 h-3.5 text-amber-400" />
              )}
              {isPaused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              onClick={() => onAbortJob(activeJob.id)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Ban className="w-3.5 h-3.5" />
              Abort
            </button>

            <button
              type="button"
              onClick={() => onAbortAndEditJob(activeJob.id)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              Abort + Edit Job
            </button>

            <button
              type="button"
              onClick={() => onDismissActiveJob(activeJob.id)}
              className="ml-auto min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1c1e24] hover:bg-[#262932] border border-[#292c34] text-[#c5cbd6] hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Done
            </button>
          </div>
        </>
      ) : (
        <div className="py-6 px-3 rounded-lg bg-[#101115] border border-dashed border-[#262932] flex flex-col items-center justify-center text-center gap-2">
          <div className="w-9 h-9 rounded-full bg-[#1a1d25] flex items-center justify-center">
            <Activity className="w-4 h-4 text-[#7f8796]" />
          </div>
          <div className="text-[12.5px] font-medium text-[#d5d9e2]">
            Printer idle &amp; ready for next job
          </div>
          <p className="text-[11px] text-[#7f8796] max-w-sm">
            Press Print in Print Review to launch a job here with live elapsed timing, pause, abort, and abort + edit controls.
          </p>
        </div>
      )}
    </section>
  );
};
