import React from 'react';
import { Layers, SlidersHorizontal } from 'lucide-react';

export interface FloatingBottomDockProps {
  visible: boolean;
  hasSelection: boolean;
  onOpenInspector: () => void;
  onOpenLayers: () => void;
}

/**
 * Fixed full-width bottom bar shown when the panel is hidden,
 * exposing centered icon-only Inspector and Layers buttons.
 */
export const FloatingBottomDock: React.FC<FloatingBottomDockProps> = ({
  visible,
  hasSelection,
  onOpenInspector,
  onOpenLayers,
}) => {
  if (!visible) return null;

  return (
    <div
      role="toolbar"
      aria-label="Panel quick access"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      className="fixed inset-x-0 bottom-0 z-40 w-full bg-[#111216] border-t border-[#2f333d] pb-safe"
    >
      <div className="h-12 w-full flex flex-nowrap items-center justify-center gap-4 px-3">
        <button
          type="button"
          title="Inspector"
          aria-label="Open Inspector"
          onClick={onOpenInspector}
          className={`relative w-10 h-9 rounded-lg inline-flex items-center justify-center active:scale-95 transition-colors ${
            hasSelection
              ? 'bg-[#242731] text-white border border-[#e85d2a]/60 hover:bg-[#2c303c]'
              : 'text-[#d5d9e2] border border-transparent hover:text-white hover:bg-[#1e2129]'
          }`}
        >
          <SlidersHorizontal
            className={`w-[18px] h-[18px] shrink-0 ${hasSelection ? 'text-[#ff8b5e]' : ''}`}
          />
          {hasSelection && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#e85d2a]"
            />
          )}
        </button>

        <span aria-hidden="true" className="h-5 w-px bg-[#2f333d]" />

        <button
          type="button"
          title="Layers"
          aria-label="Open Layers"
          onClick={onOpenLayers}
          className="w-10 h-9 rounded-lg border border-transparent hover:bg-[#1e2129] inline-flex items-center justify-center text-[#d5d9e2] hover:text-white active:scale-95 transition-colors"
        >
          <Layers className="w-[18px] h-[18px] shrink-0" />
        </button>
      </div>
    </div>
  );
};
