import React from 'react';
import { Redo2, Undo2 } from 'lucide-react';

export interface FloatingUndoRedoProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export const FloatingUndoRedo: React.FC<FloatingUndoRedoProps> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => (
  <div
    className="absolute left-2.5 top-2.5 z-50 flex flex-col items-stretch gap-1 rounded-xl border border-[#2c303a] bg-[#1a1c21]/95 backdrop-blur-sm shadow-xl shadow-black/50 p-1.5 pointer-events-auto"
    role="group"
    aria-label="Undo and redo"
    onPointerDown={(e) => e.stopPropagation()}
  >
    <button
      type="button"
      title="Undo (⌘Z)"
      aria-label="Undo"
      disabled={!canUndo}
      onClick={onUndo}
      className="w-10 h-10 rounded-lg text-[#d5d9e2] hover:text-white hover:bg-[#262932] disabled:opacity-35 inline-flex items-center justify-center transition-colors"
    >
      <Undo2 className="w-[18px] h-[18px]" />
    </button>
    <button
      type="button"
      title="Redo (⇧⌘Z)"
      aria-label="Redo"
      disabled={!canRedo}
      onClick={onRedo}
      className="w-10 h-10 rounded-lg text-[#d5d9e2] hover:text-white hover:bg-[#262932] disabled:opacity-35 inline-flex items-center justify-center transition-colors"
    >
      <Redo2 className="w-[18px] h-[18px]" />
    </button>
  </div>
);
