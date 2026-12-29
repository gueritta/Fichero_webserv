import React from 'react';
import type { PacketTelemetry } from '../../../utils/studioLog';

export interface HexTelemetryViewProps {
  telemetry: PacketTelemetry | null;
}

export const HexTelemetryView: React.FC<HexTelemetryViewProps> = ({ telemetry }) => (
  <div className="flex-1 min-h-0 overflow-y-auto p-3 font-mono text-[11px] space-y-3 bg-[#0e0f12]">
    {!telemetry ? (
      <div className="text-[#6e7685] py-3">
        No raster telemetry yet. Edit the label or open Print to capture GS v 0 byte counts and packet headers.
      </div>
    ) : (
      <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
            <div className="text-[9px] uppercase text-[#7f8796]">Raster Size</div>
            <div className="text-[#eceef2] tabular-nums">
              {telemetry.wBytes}B × {telemetry.heightDots}px
            </div>
          </div>
          <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
            <div className="text-[9px] uppercase text-[#7f8796]">Total Bytes</div>
            <div className="text-[#eceef2] tabular-nums">
              {telemetry.totalBytes.toLocaleString()} B
            </div>
          </div>
          <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
            <div className="text-[9px] uppercase text-[#7f8796]">Render Time</div>
            <div className="text-[#eceef2] tabular-nums">{telemetry.durationMs} ms</div>
          </div>
          <div className="p-2 rounded bg-[#14161b] border border-[#23262e]">
            <div className="text-[9px] uppercase text-[#7f8796]">Ink Coverage</div>
            <div className="text-[#eceef2] tabular-nums">
              {telemetry.inkCoveragePct !== undefined ? `${telemetry.inkCoveragePct}%` : '—'}
            </div>
          </div>
        </div>
        <div className="p-2.5 rounded bg-[#14161b] border border-[#23262e] space-y-1">
          {telemetry.commands.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#98a0ae]">{c.name}</span>
              <span className="text-[#e85d2a]">{c.hex}</span>
            </div>
          ))}
        </div>
        <div className="p-2.5 rounded bg-[#14161b] border border-[#23262e] text-[#c5cbd6] break-all">
          {telemetry.rasterHexHead || '—'}
        </div>
      </>
    )}
  </div>
);
