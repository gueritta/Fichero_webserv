import React, { useRef, useState } from 'react';
import type { ImageElement } from '../../types/studio';
import { clamp } from '../../utils/storage';
import { CROP_MIN_RATIO } from './stageGeometry';

export interface CropOverlayProps {
  el: ImageElement;
  pxPerMm: number;
  onApply: (crop: { x: number; y: number; w: number; h: number }) => void;
  onCancel: () => void;
}

export const CropOverlay: React.FC<CropOverlayProps> = ({ el, pxPerMm, onApply, onCancel }) => {
  const natW = el.naturalW || 640;
  const natH = el.naturalH || 480;
  const init = el.crop || { x: 0, y: 0, w: natW, h: natH };

  // Store normalized crop box [0..1] in source-pixel space
  const [box, setBox] = useState({
    x: init.x / natW,
    y: init.y / natH,
    w: init.w / natW,
    h: init.h / natH,
  });

  const dragRef = useRef<{
    handle: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    orig: typeof box;
  } | null>(null);

  const areaW = el.w * pxPerMm;
  const areaH = el.h * pxPerMm;

  const startDrag = (e: React.PointerEvent, handle: 'move' | 'nw' | 'ne' | 'sw' | 'se') => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { handle, startX: e.clientX, startY: e.clientY, orig: { ...box } };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / areaW;
    const dy = (e.clientY - d.startY) / areaH;
    const o = d.orig;
    const next = { ...o };
    const min = CROP_MIN_RATIO;
    if (d.handle === 'move') {
      next.x = clamp(o.x + dx, 0, 1 - o.w);
      next.y = clamp(o.y + dy, 0, 1 - o.h);
    } else if (d.handle === 'nw') {
      next.x = clamp(o.x + dx, 0, o.x + o.w - min);
      next.y = clamp(o.y + dy, 0, o.y + o.h - min);
      next.w = o.x + o.w - next.x;
      next.h = o.y + o.h - next.y;
    } else if (d.handle === 'ne') {
      next.y = clamp(o.y + dy, 0, o.y + o.h - min);
      next.w = clamp(o.w + dx, min, 1 - o.x);
      next.h = o.y + o.h - next.y;
    } else if (d.handle === 'sw') {
      next.x = clamp(o.x + dx, 0, o.x + o.w - min);
      next.w = o.x + o.w - next.x;
      next.h = clamp(o.h + dy, min, 1 - o.y);
    } else if (d.handle === 'se') {
      next.w = clamp(o.w + dx, min, 1 - o.x);
      next.h = clamp(o.h + dy, min, 1 - o.y);
    }
    setBox(next);
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  return (
    <div
      className="absolute z-40 select-none"
      style={{
        left: el.x * pxPerMm,
        top: el.y * pxPerMm,
        width: areaW,
        height: areaH,
      }}
      onPointerMove={onMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* Dimmed full original image reference */}
      <img
        src={el.src}
        alt="Crop source"
        className="absolute inset-0 w-full h-full object-fill opacity-40 pointer-events-none"
      />
      {/* Active keep box */}
      <div
        className="absolute border-2 border-[#e85d2a] bg-transparent cursor-move shadow-[0_0_0_9999px_rgba(17,18,20,0.52)] overflow-hidden"
        style={{
          left: `${box.x * 100}%`,
          top: `${box.y * 100}%`,
          width: `${box.w * 100}%`,
          height: `${box.h * 100}%`,
        }}
        onPointerDown={(e) => startDrag(e, 'move')}
      >
        <div className="w-full h-full grid grid-cols-3 grid-rows-3 pointer-events-none">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="border border-white/25" />
          ))}
        </div>
      </div>

      {/* Corner handles */}
      {(['nw', 'ne', 'sw', 'se'] as const).map((h) => {
        const left = h.includes('e') ? (box.x + box.w) * 100 : box.x * 100;
        const top = h.includes('s') ? (box.y + box.h) * 100 : box.y * 100;
        return (
          <div
            key={h}
            onPointerDown={(e) => startDrag(e, h)}
            className="absolute w-6 h-6 -ml-3 -mt-3 lg:w-3.5 lg:h-3.5 lg:-ml-[7px] lg:-mt-[7px] bg-white border-2 border-[#e85d2a] rounded-sm cursor-pointer z-10 touch-none"
            style={{ left: `${left}%`, top: `${top}%` }}
          />
        );
      })}

      {/* Floating confirm bar */}
      <div className="absolute left-1/2 -translate-x-1/2 -bottom-12 flex items-center gap-1.5 bg-[#17181c] border border-[#323642] rounded-lg px-2.5 py-1.5 shadow-xl whitespace-nowrap">
        <span className="text-[11px] font-mono tabular-nums text-[#98a0ae] mr-1">
          {Math.round(box.w * natW)}×{Math.round(box.h * natH)} px
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="px-2.5 py-1 text-[12px] rounded text-[#d5d9e2] hover:bg-[#2a2d36]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() =>
            onApply({
              x: Math.round(box.x * natW),
              y: Math.round(box.y * natH),
              w: Math.max(8, Math.round(box.w * natW)),
              h: Math.max(8, Math.round(box.h * natH)),
            })
          }
          className="px-3 py-1 text-[12px] font-medium rounded bg-[#e85d2a] text-white hover:bg-[#f26c3b]"
        >
          Apply
        </button>
      </div>
    </div>
  );
};
