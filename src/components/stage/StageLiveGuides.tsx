import React from 'react';
import type { LiveReadout } from './stageGeometry';

export interface StageLiveGuidesProps {
  liveReadout: LiveReadout | null;
  pxPerMm: number;
}

export const StageLiveGuides: React.FC<StageLiveGuidesProps> = ({ liveReadout, pxPerMm }) => {
  if (!liveReadout) return null;

  return (
    <>
      {liveReadout.snapX !== null && (
        <div
          className="absolute top-0 bottom-0 w-px bg-[#e85d2a] pointer-events-none z-30"
          style={{ left: liveReadout.snapX * pxPerMm }}
        />
      )}
      {liveReadout.snapY !== null && (
        <div
          className="absolute left-0 right-0 h-px bg-[#e85d2a] pointer-events-none z-30"
          style={{ top: liveReadout.snapY * pxPerMm }}
        />
      )}
      <div
        className="absolute z-40 pointer-events-none -translate-x-1/2 -translate-y-full px-2 py-1 rounded bg-[#14161a]/95 border border-[#3a3e49] text-[10px] font-mono tabular-nums text-[#eceef2] whitespace-nowrap shadow-lg"
        style={{
          left: liveReadout.screenX,
          top: Math.max(-8, liveReadout.screenY - 10),
        }}
      >
        {liveReadout.mode === 'rotate'
          ? `${liveReadout.angle}°`
          : `${liveReadout.x}, ${liveReadout.y} mm · ${liveReadout.w} × ${liveReadout.h} mm`}
        {liveReadout.nearestGapLabel && (
          <span className="text-[#e85d2a] ml-1.5">· {liveReadout.nearestGapLabel}</span>
        )}
      </div>
    </>
  );
};
