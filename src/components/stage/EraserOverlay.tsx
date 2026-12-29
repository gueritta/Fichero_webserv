import React, { useCallback, useEffect, useRef } from 'react';
import type { ImageElement } from '../../types/studio';
import { ERASER_MAX_MASK_DIM } from './stageGeometry';

export interface EraserOverlayProps {
  el: ImageElement;
  pxPerMm: number;
  brushSize: number;
  restore: boolean;
  onCommitMask: (maskDataUrl: string) => void;
  onDone: () => void;
}

export const EraserOverlay: React.FC<EraserOverlayProps> = ({
  el,
  pxPerMm,
  brushSize,
  restore,
  onCommitMask,
  onDone,
}) => {
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const natW = el.naturalW || 640;
  const natH = el.naturalH || 480;
  // Cap working mask resolution so painting and PNG serialization stay instantaneous on huge photos
  const maskScale = Math.min(1, ERASER_MAX_MASK_DIM / Math.max(natW, natH));
  const maskW = Math.max(64, Math.round(natW * maskScale));
  const maskH = Math.max(64, Math.round(natH * maskScale));

  useEffect(() => {
    const c = maskCanvasRef.current;
    if (!c) return;
    c.width = maskW;
    c.height = maskH;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, maskW, maskH);
    if (el.mask) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, maskW, maskH);
      img.src = el.mask;
    }
  }, [el.id, el.mask, maskW, maskH]);

  const paintTo = useCallback(
    (clientX: number, clientY: number, isStart: boolean) => {
      const c = maskCanvasRef.current;
      if (!c) return;
      const rect = c.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * maskW;
      const y = ((clientY - rect.top) / rect.height) * maskH;
      const radius = Math.max(3, brushSize * (maskW / 240));
      const ctx = c.getContext('2d')!;
      ctx.save();
      ctx.globalCompositeOperation = restore ? 'destination-out' : 'source-over';
      ctx.strokeStyle = 'rgba(232,93,42,0.85)';
      ctx.fillStyle = 'rgba(232,93,42,0.85)';
      ctx.lineWidth = radius * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isStart || !lastPtRef.current) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.restore();
      lastPtRef.current = { x, y };
    },
    [brushSize, maskW, maskH, restore]
  );

  const commit = () => {
    const c = maskCanvasRef.current;
    if (!c) return;
    onCommitMask(c.toDataURL('image/png'));
  };

  return (
    <div
      className="absolute z-40"
      style={{
        left: el.x * pxPerMm,
        top: el.y * pxPerMm,
        width: el.w * pxPerMm,
        height: el.h * pxPerMm,
      }}
    >
      <canvas
        ref={maskCanvasRef}
        className="w-full h-full border-2 border-[#e85d2a] cursor-crosshair touch-none opacity-65"
        onPointerDown={(e) => {
          drawingRef.current = true;
          lastPtRef.current = null;
          e.currentTarget.setPointerCapture(e.pointerId);
          paintTo(e.clientX, e.clientY, true);
        }}
        onPointerMove={(e) => {
          if (drawingRef.current) paintTo(e.clientX, e.clientY, false);
        }}
        onPointerUp={() => {
          if (drawingRef.current) {
            drawingRef.current = false;
            lastPtRef.current = null;
            commit();
          }
        }}
        onPointerCancel={() => {
          if (drawingRef.current) {
            drawingRef.current = false;
            lastPtRef.current = null;
            commit();
          }
        }}
      />
      <div className="absolute left-1/2 -translate-x-1/2 -bottom-10 flex items-center gap-2 bg-[#17181c] border border-[#323642] rounded-md px-2.5 py-1 shadow-xl whitespace-nowrap">
        <span className="text-[11px] text-[#d5d9e2]">
          {restore ? 'Restore brush active' : 'Erase brush active'}
        </span>
        <button
          type="button"
          onClick={onDone}
          className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#e85d2a] text-white hover:bg-[#f26c3b]"
        >
          Done
        </button>
      </div>
    </div>
  );
};
