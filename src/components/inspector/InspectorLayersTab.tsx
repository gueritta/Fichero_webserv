import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { SceneElement } from '../../types/studio';

export interface LockPositionsToggleProps {
  lockDrag: boolean;
  onToggleLockDrag?: () => void;
  className?: string;
}

export const LockPositionsToggle: React.FC<LockPositionsToggleProps> = ({
  lockDrag,
  onToggleLockDrag,
  className = '',
}) =>
  onToggleLockDrag ? (
    <button
      type="button"
      onClick={onToggleLockDrag}
      aria-pressed={lockDrag}
      title={
        lockDrag
          ? 'All element positions are locked — click to allow dragging again'
          : 'Lock all element positions so you can navigate and select elements easily'
      }
      className={`w-full min-h-[40px] px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-[12px] font-medium transition-colors ${
        lockDrag
          ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-[#ffd3c2]'
          : 'bg-[#1a1c22] border-[#292c34] text-[#c5cbd6] hover:bg-[#23262f] hover:text-white'
      } ${className}`}
    >
      <span className="flex items-center gap-2 min-w-0">
        {lockDrag ? (
          <Lock className="w-4 h-4 text-[#e85d2a] shrink-0" />
        ) : (
          <Unlock className="w-4 h-4 text-[#8e96a6] shrink-0" />
        )}
        <span className="truncate">
          {lockDrag ? 'Positions locked' : 'Lock all positions'}
        </span>
      </span>
      <span
        className={`text-[10px] font-mono uppercase tracking-wide shrink-0 ${
          lockDrag ? 'text-[#e85d2a]' : 'text-[#7f8796]'
        }`}
      >
        {lockDrag ? 'Tap to select' : 'Off'}
      </span>
    </button>
  ) : null;

export interface InspectorLayersTabProps {
  elements: SceneElement[];
  selectedId: string | null;
  isSheet: boolean;
  lockDrag: boolean;
  onToggleLockDrag?: () => void;
  onSelectElement: (id: string | null) => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
}

export const InspectorLayersTab: React.FC<InspectorLayersTabProps> = ({
  elements,
  selectedId,
  isSheet,
  lockDrag,
  onToggleLockDrag,
  onSelectElement,
  onReorderElement,
  onChangeElement,
  onDuplicateElement,
  onDeleteElement,
}) => (
  <div className="p-3 space-y-2 flex-1 overflow-y-auto">
    {isSheet && (
      <LockPositionsToggle lockDrag={lockDrag} onToggleLockDrag={onToggleLockDrag} />
    )}
    <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-[#7f8796] px-0.5">
      <span>Stacking Order (top to bottom)</span>
      <span className="font-mono">{elements.length}</span>
    </div>
    {elements.length === 0 ? (
      <div className="py-8 text-center text-[11px] text-[#7f8796]">
        No elements on this label yet. Use the + rail button to add one.
      </div>
    ) : (
      <div className="space-y-1.5">
        {[...elements].reverse().map((item, revIdx) => {
          const isSel = item.id === selectedId;
          const isTop = revIdx === 0;
          const isBottom = revIdx === elements.length - 1;
          const typeBadge =
            item.type === 'counter'
              ? 'CTR'
              : item.type === 'barcode'
                ? item.format === 'qr'
                  ? 'QR'
                  : 'BAR'
                : item.type === 'markdown'
                  ? 'MD'
                  : item.type === 'svg'
                    ? 'SVG'
                    : item.type === 'image'
                      ? 'IMG'
                      : item.type === 'ruler'
                        ? 'RUL'
                        : item.type === 'shape'
                          ? 'SHP'
                          : 'TXT';
          const label =
            item.type === 'text'
              ? item.text.slice(0, 26) || 'Text'
              : item.type === 'counter'
                ? item.template.slice(0, 26) || 'Counter'
                : item.type === 'barcode'
                  ? item.data.slice(0, 22) || item.format.toUpperCase()
                  : item.type === 'svg'
                    ? item.originalName || 'Vector SVG'
                    : item.type === 'markdown'
                      ? item.originalName || 'Markdown'
                      : item.type === 'image'
                        ? item.asset?.originalName || 'Image'
                        : item.type === 'ruler'
                          ? `Ruler (${item.units.join(' · ')})`
                          : item.kind;
          return (
            <div
              key={item.id}
              onClick={() => onSelectElement(item.id)}
              className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                isSel
                  ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-white'
                  : 'bg-[#111214] border-[#262932] text-[#c5cbd6] hover:border-[#3a3e49] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-[120px] flex-1">
                <span className="text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#1d2027] text-[#98a0ae] shrink-0">
                  {typeBadge}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium truncate capitalize">{label}</div>
                  <div className="text-[10px] font-mono tabular-nums text-[#7f8796]">
                    {item.x}, {item.y} · {item.w} mm
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  disabled={isTop}
                  onClick={() => onReorderElement(item.id, 'front')}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white disabled:opacity-25"
                  title="Bring to front"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isBottom}
                  onClick={() => onReorderElement(item.id, 'back')}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white disabled:opacity-25"
                  title="Send to back"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeElement(item.id, { visible: item.visible === false }, true)}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white"
                  title={item.visible === false ? 'Show layer' : 'Hide layer'}
                >
                  {item.visible === false ? (
                    <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 opacity-70" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeElement(item.id, { locked: !item.locked }, true)}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white"
                  title={item.locked ? 'Unlock layer' : 'Lock layer'}
                >
                  {item.locked ? (
                    <Lock className="w-3.5 h-3.5 text-[#e85d2a]" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 opacity-70" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateElement(item.id)}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white"
                  title="Duplicate layer"
                >
                  <Copy className="w-3.5 h-3.5 opacity-70" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteElement(item.id)}
                  className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#e85d2a]/15 text-[#e85d2a]/80 hover:text-[#e85d2a]"
                  title="Delete layer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
