import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BookmarkPlus,
  Copy,
  Crosshair,
  Layers,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { ContextMenuState } from './stageGeometry';

export interface StageContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onOpenInspector: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onCopyElement: (id: string) => void;
  onSaveSnippet: (id: string) => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
  onDeleteElement: (id: string) => void;
}

export const StageContextMenu: React.FC<StageContextMenuProps> = ({
  menu,
  onClose,
  onOpenInspector,
  onDuplicateElement,
  onCopyElement,
  onSaveSnippet,
  onCenterElement,
  onReorderElement,
  onDeleteElement,
}) => {
  return (
    <div
      className="fixed z-50 min-w-[200px] py-1.5 rounded-xl bg-[#1b1d23] border border-[#323642] shadow-2xl text-[13px]"
      style={{ left: menu.x, top: menu.y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => {
          onOpenInspector(menu.elementId);
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36] font-medium"
      >
        <SlidersHorizontal className="w-4 h-4 text-[#e85d2a]" /> Open inspector
      </button>
      <div className="my-1 border-t border-[#292c34]" />
      <button
        type="button"
        onClick={() => {
          onDuplicateElement(menu.elementId);
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <Copy className="w-4 h-4 text-[#98a0ae]" /> Duplicate
      </button>
      <button
        type="button"
        onClick={() => {
          onCopyElement(menu.elementId);
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <Layers className="w-4 h-4 text-[#98a0ae]" /> Copy element
      </button>
      <button
        type="button"
        onClick={() => {
          onSaveSnippet(menu.elementId);
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <BookmarkPlus className="w-4 h-4 text-[#98a0ae]" /> Save as snippet
      </button>
      <div className="my-1 border-t border-[#292c34]" />
      <button
        type="button"
        onClick={() => {
          onCenterElement(menu.elementId, 'h');
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <Crosshair className="w-4 h-4 text-[#98a0ae]" /> Center horizontally
      </button>
      <button
        type="button"
        onClick={() => {
          onReorderElement(menu.elementId, 'front');
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <ArrowUpToLine className="w-4 h-4 text-[#98a0ae]" /> Bring to front
      </button>
      <button
        type="button"
        onClick={() => {
          onReorderElement(menu.elementId, 'back');
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#eceef2] hover:bg-[#2a2d36]"
      >
        <ArrowDownToLine className="w-4 h-4 text-[#98a0ae]" /> Send to back
      </button>
      <div className="my-1 border-t border-[#292c34]" />
      <button
        type="button"
        onClick={() => {
          onDeleteElement(menu.elementId);
          onClose();
        }}
        className="w-full min-h-[40px] px-3.5 py-2 flex items-center gap-2.5 text-left text-[#e85d2a] hover:bg-[#e85d2a]/15"
      >
        <Trash2 className="w-4 h-4" /> Delete element
      </button>
    </div>
  );
};
