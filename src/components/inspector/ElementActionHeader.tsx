import React from 'react';
import {
  BookmarkPlus,
  Contrast,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  RotateCcw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { DOTS_PER_MM, type SceneElement } from '../../types/studio';
import type { ElementDecoration } from '../../markdown/types';

export interface ElementActionHeaderProps {
  el: SceneElement;
  currentDeco: ElementDecoration;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onDecorationChange: (nextDeco: ElementDecoration, commit?: boolean) => void;
  onDuplicateElement: (id: string) => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onSaveSnippet: (id: string) => void;
  onCopyElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onFitWidth: () => void;
  onResetElement: () => void;
}

export const ElementActionHeader: React.FC<ElementActionHeaderProps> = ({
  el,
  currentDeco,
  onChangeElement,
  onDecorationChange,
  onDuplicateElement,
  onCenterElement,
  onSaveSnippet,
  onCopyElement,
  onDeleteElement,
  onFitWidth,
  onResetElement,
}) => (
  <div className="px-3 py-2.5 border-b border-[#292c34] space-y-2 bg-[#14161b]">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold text-[#eceef2] capitalize truncate">
          {el.type === 'counter'
            ? 'Smart Counter'
            : el.type === 'svg'
              ? 'Vector SVG'
              : el.type === 'ruler'
                ? el.matchMediaWidth
                  ? 'Ruler · Dynamic'
                  : 'Ruler'
                : el.type}
        </h2>
        <p className="text-[10px] font-mono tabular-nums text-[#7f8796]">
          {el.x}, {el.y} mm · {el.w} mm ({Math.round(el.w * DOTS_PER_MM)} dots)
        </p>
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          title={el.visible === false ? 'Show element' : 'Hide element'}
          onClick={() =>
            onChangeElement(
              el.id,
              { visible: el.visible === false },
              true,
              el.visible === false ? 'Show' : 'Hide'
            )
          }
          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]"
        >
          {el.visible === false ? (
            <EyeOff className="w-4 h-4 text-amber-400" />
          ) : (
            <Eye className="w-4 h-4" />
          )}
        </button>
        <button
          type="button"
          title={el.locked ? 'Unlock element' : 'Lock element'}
          onClick={() =>
            onChangeElement(
              el.id,
              { locked: !el.locked },
              true,
              el.locked ? 'Unlock' : 'Lock'
            )
          }
          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]"
        >
          {el.locked ? (
            <Lock className="w-4 h-4 text-[#e85d2a]" />
          ) : (
            <Unlock className="w-4 h-4" />
          )}
        </button>
        <button
          type="button"
          title="Save as snippet"
          onClick={() => onSaveSnippet(el.id)}
          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]"
        >
          <BookmarkPlus className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Copy element"
          onClick={() => onCopyElement(el.id)}
          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]"
        >
          <Copy className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Delete element"
          onClick={() => onDeleteElement(el.id)}
          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#e85d2a] hover:bg-[#e85d2a]/15"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>

    {/* Pinned Contextual Quick Actions — always one single row */}
    <div className="grid grid-cols-6 gap-1">
      <button
        type="button"
        onClick={() => onDuplicateElement(el.id)}
        title="Duplicate element"
        aria-label="Duplicate element"
        className="min-w-0 h-[40px] px-0.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[9.5px] leading-none text-[#d5d9e2] flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors"
      >
        <Copy className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-full">Dup</span>
      </button>
      <button
        type="button"
        onClick={() => onDecorationChange({ ...currentDeco, invert: !currentDeco.invert }, true)}
        title="Toggle invert polarity"
        aria-label="Toggle invert polarity"
        className={`min-w-0 h-[40px] px-0.5 rounded-lg border text-[9.5px] leading-none flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors ${
          el.invert || currentDeco.invert
            ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
            : 'bg-[#1e2026] hover:bg-[#2a2d36] border-[#2f333d] text-[#d5d9e2]'
        }`}
      >
        <Contrast className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-full">Invert</span>
      </button>
      <button
        type="button"
        onClick={() => onCenterElement(el.id, 'h')}
        title="Center horizontally"
        aria-label="Center horizontally"
        className="min-w-0 h-[40px] px-0.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[9.5px] leading-none text-[#d5d9e2] flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors"
      >
        <span className="font-mono text-[11px] font-semibold leading-none h-3.5 flex items-center">↔</span>
        <span className="truncate max-w-full">Ctr H</span>
      </button>
      <button
        type="button"
        onClick={() => onCenterElement(el.id, 'v')}
        title="Center vertically"
        aria-label="Center vertically"
        className="min-w-0 h-[40px] px-0.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[9.5px] leading-none text-[#d5d9e2] flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors"
      >
        <span className="font-mono text-[11px] font-semibold leading-none h-3.5 flex items-center">↕</span>
        <span className="truncate max-w-full">Ctr V</span>
      </button>
      <button
        type="button"
        onClick={onFitWidth}
        title="Fit element to label width (1 mm margins)"
        aria-label="Fit width"
        className="min-w-0 h-[40px] px-0.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[9.5px] leading-none text-[#d5d9e2] flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors"
      >
        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-full">Fit W</span>
      </button>
      <button
        type="button"
        onClick={onResetElement}
        title="Reset transform & decorations"
        aria-label="Reset element"
        className="min-w-0 h-[40px] px-0.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[9.5px] leading-none text-[#98a0ae] hover:text-white flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-full">Reset</span>
      </button>
    </div>
  </div>
);
