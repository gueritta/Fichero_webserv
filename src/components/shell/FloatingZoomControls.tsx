import React, { useRef } from 'react';
import { Maximize2, Minus, Plus, Scan } from 'lucide-react';
import { FIT_LOCK_LONG_PRESS_MS } from '../../constants/studioConfig';

export interface FloatingZoomControlsProps {
  zoom: number;
  minZoom: number;
  maxZoom: number;
  fitLock: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToView: () => void;
  onFitToScreen: () => void;
  onToggleFitLock: () => void;
}

export const FloatingZoomControls: React.FC<FloatingZoomControlsProps> = ({
  zoom,
  minZoom,
  maxZoom,
  fitLock,
  onZoomIn,
  onZoomOut,
  onFitToView,
  onFitToScreen,
  onToggleFitLock,
}) => {
  const fitLockTimerRef = useRef<number | null>(null);

  const clearFitLockTimer = () => {
    if (fitLockTimerRef.current) {
      window.clearTimeout(fitLockTimerRef.current);
      fitLockTimerRef.current = null;
    }
  };

  return (
    <div
      className="absolute right-2.5 top-2.5 z-50 flex flex-col items-stretch gap-1 p-1.5 rounded-xl border border-[#2c303a] bg-[#1a1c21]/95 backdrop-blur-sm shadow-xl shadow-black/50 pointer-events-auto"
      role="group"
      aria-label="Canvas zoom controls"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        title="Zoom in (⌘+wheel)"
        aria-label="Zoom in"
        disabled={zoom >= maxZoom - 0.001}
        onClick={onZoomIn}
        className="w-10 h-10 rounded-lg text-[#d5d9e2] hover:text-white hover:bg-[#262932] disabled:opacity-35 inline-flex items-center justify-center transition-colors"
      >
        <Plus className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        title="Zoom out (⌘+wheel)"
        aria-label="Zoom out"
        disabled={zoom <= minZoom + 0.001}
        onClick={onZoomOut}
        className="w-10 h-10 rounded-lg text-[#d5d9e2] hover:text-white hover:bg-[#262932] disabled:opacity-35 inline-flex items-center justify-center transition-colors"
      >
        <Minus className="w-[18px] h-[18px]" />
      </button>
      <span className="h-px bg-[#2c303a] mx-1.5" aria-hidden="true" />
      <button
        type="button"
        title="Fit to view — zoom to the selected element (or the whole sheet if nothing is selected)"
        aria-label="Fit to view"
        onClick={onFitToView}
        className="w-10 h-10 rounded-lg text-[#d5d9e2] hover:text-white hover:bg-[#262932] inline-flex items-center justify-center transition-colors"
      >
        <Scan className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        title={
          fitLock
            ? 'Fit lock on — click to fit sheet to screen, long-press to unlock'
            : 'Fit to screen — long-press to lock fit to view space'
        }
        aria-label="Fit to screen"
        aria-pressed={fitLock}
        onClick={onFitToScreen}
        onPointerDown={(e) => {
          e.stopPropagation();
          fitLockTimerRef.current = window.setTimeout(() => {
            fitLockTimerRef.current = null;
            onToggleFitLock();
          }, FIT_LOCK_LONG_PRESS_MS);
        }}
        onPointerUp={clearFitLockTimer}
        onPointerLeave={clearFitLockTimer}
        onPointerCancel={clearFitLockTimer}
        className={`relative w-10 h-10 rounded-lg inline-flex items-center justify-center transition-colors ${
          fitLock
            ? 'bg-[#e85d2a] text-white hover:bg-[#f26c3b]'
            : 'text-[#d5d9e2] hover:text-white hover:bg-[#262932]'
        }`}
      >
        <Maximize2 className="w-[18px] h-[18px]" />
        {fitLock && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-white" />
        )}
      </button>
    </div>
  );
};
