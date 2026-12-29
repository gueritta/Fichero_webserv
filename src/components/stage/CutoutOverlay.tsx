import React, { useMemo, useRef, useState } from 'react';
import type { CutoutPoint, ImageCutout, ImageCutoutPreset, ImageElement } from '../../types/studio';
import { clamp } from '../../utils/storage';
import {
  buildCutoutSvgPath,
  createCutoutFromPreset,
  getCutoutPresetPoints,
  isPolygonEditableCutout,
} from '../../engine/thermal/cutoutGeometry';

export interface CutoutOverlayProps {
  el: ImageElement;
  pxPerMm: number;
  onChangeCutout: (cutout: ImageCutout, commit: boolean, historyLabel?: string) => void;
  onDone: () => void;
}

const QUICK_SHAPES: Array<{ id: ImageCutoutPreset; label: string }> = [
  { id: 'trapezoid', label: 'Trap' },
  { id: 'triangle', label: 'Tri' },
  { id: 'diamond', label: 'Dia' },
  { id: 'hexagon', label: 'Hex' },
  { id: 'circle', label: 'Circle' },
  { id: 'rounded', label: 'Round' },
];

export const CutoutOverlay: React.FC<CutoutOverlayProps> = ({
  el,
  pxPerMm,
  onChangeCutout,
  onDone,
}) => {
  const areaW = Math.max(24, el.w * pxPerMm);
  const areaH = Math.max(24, el.h * pxPerMm);

  const activeCutout: ImageCutout = useMemo(() => {
    if (el.cutout && el.cutout.shape !== 'none') return el.cutout;
    return createCutoutFromPreset('trapezoid');
  }, [el.cutout]);

  const editable = isPolygonEditableCutout(activeCutout);
  const pts: CutoutPoint[] = useMemo(() => {
    if (activeCutout.points && activeCutout.points.length >= 3) return activeCutout.points;
    return getCutoutPresetPoints(activeCutout.shape, activeCutout.radius);
  }, [activeCutout]);

  const [symX, setSymX] = useState(false);
  const dragRef = useRef<{
    kind: 'vertex' | 'move';
    index: number;
    startX: number;
    startY: number;
    origPts: CutoutPoint[];
  } | null>(null);

  const latestCutoutRef = useRef<ImageCutout>(activeCutout);
  latestCutoutRef.current = activeCutout;

  const commitPoints = (nextPts: CutoutPoint[], commit: boolean, label = 'Edit cutout shape') => {
    const next: ImageCutout = {
      ...activeCutout,
      points: nextPts,
    };
    latestCutoutRef.current = next;
    onChangeCutout(next, commit, label);
  };

  const handleVertexDown = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    // Right-click or Alt+click removes a vertex (minimum 3 vertices)
    if ((e.button === 2 || e.altKey) && pts.length > 3) {
      e.preventDefault();
      const filtered = pts.filter((_, i) => i !== idx);
      commitPoints(filtered, true, 'Remove cutout vertex');
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'vertex',
      index: idx,
      startX: e.clientX,
      startY: e.clientY,
      origPts: pts.map((p) => ({ ...p })),
    };
  };

  const handleBodyDown = (e: React.PointerEvent) => {
    if (!editable) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'move',
      index: -1,
      startX: e.clientX,
      startY: e.clientY,
      origPts: pts.map((p) => ({ ...p })),
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    const dx = (e.clientX - d.startX) / areaW;
    const dy = (e.clientY - d.startY) / areaH;

    if (d.kind === 'vertex') {
      const next = d.origPts.map((p) => ({ ...p }));
      const orig = d.origPts[d.index];
      const nx = clamp(orig.x + dx, 0, 1);
      const ny = clamp(orig.y + dy, 0, 1);
      next[d.index] = { x: nx, y: ny };

      // Optional horizontal symmetry pairing for 4-pt trapezoid/rect editing
      if (symX && next.length === 4) {
        const pairMap: Record<number, number> = { 0: 1, 1: 0, 2: 3, 3: 2 };
        const mate = pairMap[d.index];
        if (mate !== undefined) {
          next[mate] = { x: clamp(1 - nx, 0, 1), y: ny };
        }
      }
      commitPoints(next, false);
    } else if (d.kind === 'move') {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of d.origPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const cdx = clamp(dx, -minX, 1 - maxX);
      const cdy = clamp(dy, -minY, 1 - maxY);
      const next = d.origPts.map((p) => ({ x: p.x + cdx, y: p.y + cdy }));
      commitPoints(next, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    dragRef.current = null;
    onChangeCutout(
      latestCutoutRef.current,
      true,
      d.kind === 'move' ? 'Move cutout shape' : 'Edit cutout vertex'
    );
  };

  const insertMidpoint = (edgeIdx: number, e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
    const a = pts[edgeIdx];
    const b = pts[(edgeIdx + 1) % pts.length];
    const mid: CutoutPoint = {
      x: clamp((a.x + b.x) / 2, 0, 1),
      y: clamp((a.y + b.y) / 2, 0, 1),
    };
    const next = [...pts.slice(0, edgeIdx + 1), mid, ...pts.slice(edgeIdx + 1)];
    commitPoints(next, true, 'Add cutout vertex');
  };

  const outerPath = `M 0 0 H ${areaW} V ${areaH} H 0 Z`;
  const shapePath = buildCutoutSvgPath(activeCutout, areaW, areaH);
  const isPunch = activeCutout.mode === 'punch';
  const maskFillPath = isPunch ? shapePath : `${outerPath} ${shapePath}`;

  return (
    <div
      className="absolute z-40 select-none"
      style={{
        left: el.x * pxPerMm,
        top: el.y * pxPerMm,
        width: areaW,
        height: areaH,
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dimmed full-image guide beneath the live cutout mask */}
      <img
        src={el.src}
        alt="Cutout guide"
        className="absolute inset-0 w-full h-full object-fill opacity-35 pointer-events-none"
      />

      {/* Crisp SVG evenodd dim overlay + dashed/solid orange cutout contour */}
      <svg
        width={areaW}
        height={areaH}
        viewBox={`0 0 ${areaW} ${areaH}`}
        className="absolute inset-0 overflow-visible"
      >
        <path
          d={maskFillPath}
          fill="rgba(17,18,20,0.58)"
          fillRule="evenodd"
          className="pointer-events-none"
        />
        <path
          d={shapePath}
          fill="rgba(232,93,42,0.06)"
          stroke="#e85d2a"
          strokeWidth={1.75}
          strokeLinejoin="round"
          className={editable ? 'cursor-move' : 'pointer-events-none'}
          onPointerDown={handleBodyDown}
        />
        {/* Subtle clickable edge midpoint handles to insert free-form vertices */}
        {editable &&
          pts.length < 16 &&
          pts.map((a, i) => {
            const b = pts[(i + 1) % pts.length];
            const mx = ((a.x + b.x) / 2) * areaW;
            const my = ((a.y + b.y) / 2) * areaH;
            return (
              <circle
                key={`mid-${i}`}
                cx={mx}
                cy={my}
                r={4.2}
                fill="#17181c"
                stroke="#e85d2a"
                strokeWidth={1.25}
                className="cursor-copy opacity-80 hover:opacity-100"
                onPointerDown={(e) => insertMidpoint(i, e)}
              >
                <title>Click to add vertex</title>
              </circle>
            );
          })}
      </svg>

      {/* Draggable corner/vertex handles */}
      {editable &&
        pts.map((pt, idx) => (
          <div
            key={`v-${idx}`}
            onPointerDown={(e) => handleVertexDown(e, idx)}
            title="Drag to reshape · Alt+Click or Right-Click to remove"
            className="absolute w-6 h-6 -ml-3 -mt-3 lg:w-3.5 lg:h-3.5 lg:-ml-[7px] lg:-mt-[7px] bg-white border-2 border-[#e85d2a] rounded-full shadow-md cursor-grab active:cursor-grabbing z-10 touch-none"
            style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
          />
        ))}

      {/* Compact live cutout bar anchored below element */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute left-1/2 -translate-x-1/2 -bottom-12 flex items-center gap-1 bg-[#17181c]/95 border border-[#323642] rounded-lg px-2 py-1 shadow-xl whitespace-nowrap z-20"
      >
        {QUICK_SHAPES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() =>
              onChangeCutout(createCutoutFromPreset(s.id, activeCutout), true, `Cutout: ${s.label}`)
            }
            className={`px-1.5 py-0.5 text-[10.5px] rounded transition-colors ${
              activeCutout.shape === s.id
                ? 'bg-[#e85d2a] text-white font-medium'
                : 'text-[#b7bfce] hover:text-white hover:bg-[#2a2d36]'
            }`}
          >
            {s.label}
          </button>
        ))}

        {editable && pts.length === 4 && (
          <button
            type="button"
            title="Mirror horizontal pairs while dragging"
            onClick={() => setSymX((v) => !v)}
            className={`px-1.5 py-0.5 text-[10.5px] rounded border transition-colors ${
              symX
                ? 'border-[#e85d2a] bg-[#e85d2a]/20 text-[#ffb090]'
                : 'border-[#323642] text-[#98a0ae] hover:text-white'
            }`}
          >
            Sym
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (activeCutout.shape !== 'none') {
              onChangeCutout(
                createCutoutFromPreset(activeCutout.shape, activeCutout),
                true,
                'Reset cutout'
              );
            }
          }}
          className="px-1.5 py-0.5 text-[10.5px] rounded text-[#98a0ae] hover:text-white hover:bg-[#2a2d36]"
        >
          Reset
        </button>

        <button
          type="button"
          onClick={onDone}
          className="ml-0.5 px-2.5 py-0.5 text-[11px] font-medium rounded bg-[#e85d2a] text-white hover:bg-[#f26c3b]"
        >
          Done
        </button>
      </div>
    </div>
  );
};
