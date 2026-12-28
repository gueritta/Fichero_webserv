import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  GripHorizontal,
  Layers,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { InspectorTab } from '../types/studio';

interface BottomPanelProps {
  open: boolean;
  activeTab: InspectorTab;
  elementCount: number;
  height: number;
  expandedMobile: boolean;
  hasSelection: boolean;
  renderContent: () => React.ReactNode;
  onTabChange: (tab: InspectorTab) => void;
  onResize: (height: number) => void;
  onToggleExpandMobile: () => void;
  onClose: () => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  open,
  activeTab,
  elementCount,
  height,
  expandedMobile,
  hasSelection,
  renderContent,
  onTabChange,
  onResize,
  onToggleExpandMobile,
  onClose,
}) => {
  const dragStartRef = useRef<{ y: number; h: number } | null>(null);
  const [resizing, setResizing] = useState(false);

  if (!open) return null;

  const clampHeight = (raw: number) => {
    const maxH = Math.max(260, Math.floor(window.innerHeight * 0.85));
    return Math.round(Math.max(150, Math.min(maxH, raw)));
  };

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    const startH = expandedMobile ? Math.floor(window.innerHeight * 0.74) : height;
    dragStartRef.current = { y: e.clientY, h: startH };
    setResizing(true);
    if (expandedMobile) {
      onToggleExpandMobile();
      onResize(clampHeight(startH));
    }
  };

  const handlePointerMoveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const delta = dragStartRef.current.y - e.clientY;
    onResize(clampHeight(dragStartRef.current.h + delta));
  };

  const handlePointerUpResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragStartRef.current = null;
    setResizing(false);
  };

  const computedHeight = expandedMobile
    ? '74dvh'
    : `clamp(150px, ${Math.round(height)}px, 85dvh)`;

  return (
    <section
      style={{ height: computedHeight }}
      className="min-[900px]:hidden shrink-0 flex flex-col border-t border-[#2f333d] bg-[#111216] text-[#d5d9e2] z-20"
      aria-label="Inspector and Layers Panel"
    >
      {/* Prominent Top Drag Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize bottom panel"
        aria-valuemin={150}
        aria-valuemax={850}
        aria-valuenow={Math.round(height)}
        tabIndex={0}
        onPointerDown={handlePointerDownResize}
        onPointerMove={handlePointerMoveResize}
        onPointerUp={handlePointerUpResize}
        onPointerCancel={handlePointerUpResize}
        onDoubleClick={onToggleExpandMobile}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onResize(clampHeight(height + 24));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onResize(clampHeight(height - 24));
          }
        }}
        title="Drag to resize bottom panel (double-click to toggle maximize)"
        className={`h-6 w-full cursor-row-resize flex items-center justify-center shrink-0 touch-none select-none border-b border-[#1f2229] transition-colors group ${
          resizing ? 'bg-[#e85d2a]/25' : 'bg-[#14151a] hover:bg-[#1f222a]'
        }`}
      >
        <div
          className={`flex items-center justify-center px-5 py-1 rounded-full transition-colors ${
            resizing
              ? 'bg-[#e85d2a]/30 text-[#ff8b5e]'
              : 'text-[#6c7484] group-hover:text-[#d5d9e2] group-hover:bg-[#2a2e38]'
          }`}
        >
          <GripHorizontal className="w-5 h-3.5" />
        </div>
      </div>

      {/* Shared Inspector | Layers Menu Header */}
      <div className="h-[48px] shrink-0 px-2.5 border-b border-[#23262e] bg-[#141519] flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTabChange('inspector')}
            className={`min-h-[36px] px-3 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              activeTab === 'inspector' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
            } ${!hasSelection && activeTab !== 'inspector' ? 'opacity-70' : ''}`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Inspector
          </button>
          <button
            type="button"
            onClick={() => onTabChange('layers')}
            className={`min-h-[36px] px-3 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              activeTab === 'layers' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Layers</span>
            <span className="font-mono text-[11px] text-[#7f8796]">({elementCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpandMobile}
            title={expandedMobile ? 'Restore height' : 'Maximize panel'}
            className="min-w-[38px] min-h-[38px] rounded-lg text-[#8e96a6] hover:text-white hover:bg-[#242731] flex items-center justify-center"
          >
            {expandedMobile ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Collapse panel"
            aria-label="Collapse panel"
            className="min-w-[38px] min-h-[38px] rounded-lg text-[#c5cbd6] hover:text-white hover:bg-[#242731] flex items-center justify-center"
          >
            <ChevronDown className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close panel"
            aria-label="Close panel"
            className="min-w-[38px] min-h-[38px] rounded-lg text-[#8e96a6] hover:text-white hover:bg-[#242731] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* PANEL CONTENT */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#17181c]">
        {activeTab === 'inspector' && !hasSelection ? (
          <div className="flex-1 flex items-center justify-center p-4 text-[12px] text-[#7f8796] text-center">
            Select an element on the canvas or switch to Layers to pick one.
          </div>
        ) : (
          renderContent()
        )}
      </div>
    </section>
  );
};
