import React from 'react';
import { ClipboardCopy, ClipboardPaste } from 'lucide-react';
import type { SceneElement } from '../../types/studio';
import { createDefaultElementDecoration, type ElementDecoration } from '../../markdown/types';
import { DecorationControls } from '../../markdown/DecorationControls';
import { loadDecorationClipboard, saveDecorationClipboard } from '../../utils/elementDecoration';
import { SectionAccordion } from './InspectorPrimitives';

export interface SurfaceSectionProps {
  el: SceneElement;
  currentDeco: ElementDecoration;
  decoActiveCount: number;
  hasClipboardStyle: boolean;
  open: boolean;
  onToggle: () => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onDecorationChange: (nextDeco: ElementDecoration, commit?: boolean) => void;
  onClipboardStyleChange: (hasClip: boolean) => void;
  onToast: (msg: string) => void;
}

export const SurfaceSection: React.FC<SurfaceSectionProps> = ({
  el,
  currentDeco,
  decoActiveCount,
  hasClipboardStyle,
  open,
  onToggle,
  onChangeElement,
  onDecorationChange,
  onClipboardStyleChange,
  onToast,
}) => (
  <SectionAccordion
    title="Surface & Decorations"
    badge={decoActiveCount > 0 ? `${decoActiveCount} on` : `${Math.round((el.opacity ?? 1) * 100)}%`}
    open={open}
    onToggle={onToggle}
  >
    {/* Opacity (with pointer/touch/key commit fix!) */}
    <div className="space-y-1">
      <div className="flex justify-between text-[10.5px]">
        <span className="text-[#98a0ae]">Opacity</span>
        <span className="font-mono tabular-nums text-[#eceef2]">
          {Math.round((el.opacity ?? 1) * 100)}%
        </span>
      </div>
      <input
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={el.opacity ?? 1}
        onChange={(e) => onChangeElement(el.id, { opacity: Number(e.target.value) }, false)}
        onPointerUp={(e) =>
          onChangeElement(
            el.id,
            { opacity: Number((e.target as HTMLInputElement).value) },
            true,
            'Opacity'
          )
        }
        onTouchEnd={(e) =>
          onChangeElement(
            el.id,
            { opacity: Number((e.target as HTMLInputElement).value) },
            true,
            'Opacity'
          )
        }
        onKeyUp={(e) =>
          onChangeElement(
            el.id,
            { opacity: Number((e.target as HTMLInputElement).value) },
            true,
            'Opacity'
          )
        }
        className="w-full studio-slider"
      />
    </div>

    {el.type === 'markdown' ? (
      <div className="text-[11px] text-[#8e96a6] p-2.5 rounded-lg bg-[#111214] border border-[#262932]">
        Markdown sub-elements (`H1–H6`, `Paragraph`, `Table`, `List`, `Blockquote`, `Code`, `HR`) each configure their own Box &amp; Rule Decorations inside <span className="text-[#eceef2]">Content &amp; Data</span> above.
      </div>
    ) : (
      <div className="space-y-2.5 pt-1 border-t border-[#242730]">
        {/* Copy / Paste Decoration Subset */}
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              saveDecorationClipboard(currentDeco);
              onClipboardStyleChange(true);
              onToast('Copied surface decoration');
            }}
            className="flex-1 min-h-[38px] py-1.5 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
          >
            <ClipboardCopy className="w-3.5 h-3.5" /> Copy style
          </button>
          <button
            type="button"
            disabled={!hasClipboardStyle}
            onClick={() => {
              const clip = loadDecorationClipboard();
              if (!clip) return;
              onDecorationChange(clip, true);
              onToast('Applied copied decoration');
            }}
            className="flex-1 min-h-[38px] py-1.5 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] disabled:opacity-35 flex items-center justify-center gap-1.5"
          >
            <ClipboardPaste className="w-3.5 h-3.5" /> Paste style
          </button>
        </div>

        <DecorationControls
          value={currentDeco}
          elementLabel={el.type.toUpperCase()}
          onChange={(next, commit) => onDecorationChange(next, commit)}
          onReset={() => onDecorationChange(createDefaultElementDecoration(), true)}
        />
      </div>
    )}
  </SectionAccordion>
);
