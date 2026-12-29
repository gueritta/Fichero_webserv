import React, { useRef } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  BookmarkPlus,
  Contrast,
  Copy,
  Crop,
  Eraser,
  Lock,
  MoreHorizontal,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { SceneElement } from '../../types/studio';
import { AnchoredPopover } from '../shell/AnchoredPopover';
import type { FloatingToolbarPos } from './stageGeometry';

export interface SelectionFloatingToolbarProps {
  selectedEl: SceneElement;
  position: FloatingToolbarPos;
  moreOpen: boolean;
  onToggleMore: () => void;
  onCloseMore: () => void;
  onDismiss: () => void;
  onEdit: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onSaveSnippet: (id: string) => void;
  onToggleCrop: (v: boolean) => void;
  onToggleCutout: (v: boolean) => void;
  onToggleEraser: (v: boolean) => void;
}

const ELEMENT_TYPE_LABELS: Record<SceneElement['type'], string> = {
  text: 'Text',
  image: 'Image',
  svg: 'SVG',
  barcode: 'Barcode',
  shape: 'Shape',
  counter: 'Counter',
  markdown: 'Markdown',
  ruler: 'Ruler',
};

const POPOVER_TILE_CLASS =
  'min-w-0 min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-left text-[12px] font-medium text-[#e6e9f0] bg-[#22252d] hover:bg-[#2c303a] active:scale-[0.98] transition-colors';

const SECTION_LABEL_CLASS =
  'text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7c8496] px-1 mb-1';

export const SelectionFloatingToolbar: React.FC<SelectionFloatingToolbarProps> = ({
  selectedEl,
  position,
  moreOpen,
  onToggleMore,
  onCloseMore,
  onDismiss,
  onEdit,
  onDuplicateElement,
  onDeleteElement,
  onCenterElement,
  onReorderElement,
  onChangeElement,
  onSaveSnippet,
  onToggleCrop,
  onToggleCutout,
  onToggleEraser,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const typeLabel = ELEMENT_TYPE_LABELS[selectedEl.type] || 'Element';
  const hasActiveState = Boolean(selectedEl.invert || selectedEl.locked);

  return (
    <div
      ref={containerRef}
      role="toolbar"
      aria-label="Selected element quick actions"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="absolute z-40 -translate-x-1/2 flex flex-nowrap items-center gap-1 p-1.5 rounded-xl bg-[#17181c]/95 backdrop-blur-md border border-[#323642] shadow-2xl shadow-black/60"
      style={{
        left: position.left,
        top: position.top,
      }}
    >
      {/* Tier 1: Primary action */}
      <button
        type="button"
        title="Edit properties (long-press element)"
        aria-label="Edit element"
        onClick={() => {
          onDismiss();
          onEdit(selectedEl.id);
        }}
        className="min-h-[40px] px-3.5 rounded-lg text-[13px] font-medium text-white bg-[#e85d2a] hover:bg-[#f26c3b] active:scale-95 transition-transform flex items-center gap-1.5 shrink-0 whitespace-nowrap"
      >
        <SlidersHorizontal className="w-[17px] h-[17px] shrink-0" />
        <span>Edit</span>
      </button>

      <div aria-hidden="true" className="w-px h-6 bg-[#2f333d] mx-0.5 shrink-0" />

      {/* Tier 2: Quick clone & grouped overflow menu */}
      <button
        type="button"
        title="Duplicate (Alt+Drag)"
        aria-label="Duplicate element"
        onClick={() => {
          onCloseMore();
          onDuplicateElement(selectedEl.id);
        }}
        className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#d5d9e2] hover:text-white hover:bg-[#2a2d36] transition-colors shrink-0"
      >
        <Copy className="w-[17px] h-[17px]" />
      </button>

      <button
        type="button"
        title="More element actions"
        aria-label="More element actions"
        aria-haspopup="menu"
        aria-expanded={moreOpen}
        onClick={onToggleMore}
        className={`min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center shrink-0 transition-colors relative ${
          moreOpen
            ? 'bg-[#2a2d36] text-white'
            : 'text-[#d5d9e2] hover:text-white hover:bg-[#2a2d36]'
        }`}
      >
        <MoreHorizontal className="w-[18px] h-[18px]" />
        {hasActiveState && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#e85d2a]"
          />
        )}
      </button>

      <div aria-hidden="true" className="w-px h-6 bg-[#2f333d] mx-0.5 shrink-0" />

      {/* Tier 3: Destructive action */}
      <button
        type="button"
        title="Delete element"
        aria-label="Delete element"
        onClick={() => {
          onDismiss();
          onDeleteElement(selectedEl.id);
        }}
        className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors shrink-0"
      >
        <Trash2 className="w-[17px] h-[17px]" />
      </button>

      <AnchoredPopover
        open={moreOpen}
        onClose={onCloseMore}
        containerRef={containerRef}
        side={position.popoverSide}
        align={position.popoverAlign}
        role="menu"
        ariaLabel="Element actions"
        className="w-[264px] max-w-[calc(100vw-20px)] p-2.5"
      >
        {/* Header with element context */}
        <div className="flex items-center justify-between gap-2 px-1 pb-2 mb-2 border-b border-[#282c36]">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#c7cdd9] truncate">
            {typeLabel} Actions
          </span>
          {hasActiveState && (
            <span className="text-[10px] font-medium text-[#ff9f78] shrink-0 whitespace-nowrap">
              {[selectedEl.invert && 'Inverted', selectedEl.locked && 'Locked']
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {/* Arrange: alignment & stacking */}
          <section>
            <div className={SECTION_LABEL_CLASS}>Arrange</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onCenterElement(selectedEl.id, 'h');
                }}
                className={POPOVER_TILE_CLASS}
              >
                <AlignCenterHorizontal className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                <span className="truncate">Center H</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onCenterElement(selectedEl.id, 'v');
                }}
                className={POPOVER_TILE_CLASS}
              >
                <AlignCenterVertical className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                <span className="truncate">Center V</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onReorderElement(selectedEl.id, 'front');
                }}
                className={POPOVER_TILE_CLASS}
              >
                <ArrowUpToLine className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                <span className="truncate">Bring Front</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onReorderElement(selectedEl.id, 'back');
                }}
                className={POPOVER_TILE_CLASS}
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                <span className="truncate">Send Back</span>
              </button>
            </div>
          </section>

          {/* Image-specific editing tools */}
          {selectedEl.type === 'image' && (
            <section>
              <div className={SECTION_LABEL_CLASS}>Image</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDismiss();
                    onToggleCrop(true);
                  }}
                  className={POPOVER_TILE_CLASS}
                >
                  <Crop className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                  <span className="truncate">Crop</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDismiss();
                    onToggleCutout(true);
                  }}
                  className={POPOVER_TILE_CLASS}
                >
                  <Scissors className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                  <span className="truncate">Cut</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDismiss();
                    onToggleEraser(true);
                  }}
                  className={POPOVER_TILE_CLASS}
                >
                  <Eraser className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                  <span className="truncate">Erase</span>
                </button>
              </div>
            </section>
          )}

          {/* Appearance & Lock state toggles */}
          <section>
            <div className={SECTION_LABEL_CLASS}>State</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onChangeElement(selectedEl.id, { invert: !selectedEl.invert }, true, 'Toggle invert');
                }}
                className={`min-w-0 min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-left text-[12px] font-medium transition-colors ${
                  selectedEl.invert
                    ? 'bg-[#e85d2a]/20 text-[#ffb090] border border-[#e85d2a]/50'
                    : 'text-[#e6e9f0] bg-[#22252d] hover:bg-[#2c303a]'
                }`}
              >
                <Contrast className={`w-3.5 h-3.5 shrink-0 ${selectedEl.invert ? 'text-[#ff9369]' : 'text-[#98a0ae]'}`} />
                <span className="truncate">{selectedEl.invert ? 'Inverted' : 'Invert'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMore();
                  onChangeElement(
                    selectedEl.id,
                    { locked: !selectedEl.locked },
                    true,
                    selectedEl.locked ? 'Unlock' : 'Lock'
                  );
                }}
                className={`min-w-0 min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-left text-[12px] font-medium transition-colors ${
                  selectedEl.locked
                    ? 'bg-[#e85d2a]/20 text-[#ffb090] border border-[#e85d2a]/50'
                    : 'text-[#e6e9f0] bg-[#22252d] hover:bg-[#2c303a]'
                }`}
              >
                {selectedEl.locked ? (
                  <Lock className="w-3.5 h-3.5 text-[#ff9369] shrink-0" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
                )}
                <span className="truncate">{selectedEl.locked ? 'Unlock' : 'Lock'}</span>
              </button>
            </div>
          </section>

          {/* Reusable snippet action */}
          <div className="pt-2 border-t border-[#282c36]">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDismiss();
                onSaveSnippet(selectedEl.id);
              }}
              className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 text-left text-[12px] font-medium text-[#d5d9e2] hover:text-white bg-[#1e2128] hover:bg-[#282c36] transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#98a0ae] shrink-0" />
              <span className="truncate">Save as Snippet</span>
            </button>
          </div>
        </div>
      </AnchoredPopover>
    </div>
  );
};
