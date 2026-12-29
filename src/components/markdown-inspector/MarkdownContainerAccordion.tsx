import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ContainerStyleRule, TextAlignKind } from '../../markdown/types';
import { ThermalBorderControls } from '../../markdown/ThermalBorderControls';
import { ROLE_DISPLAY } from './markdownInspectorConfig';

export interface MarkdownContainerAccordionProps {
  open: boolean;
  container: ContainerStyleRule;
  onToggle: () => void;
  onUpdateContainer: (patch: Partial<ContainerStyleRule>, commit?: boolean) => void;
}

export const MarkdownContainerAccordion: React.FC<MarkdownContainerAccordionProps> = ({
  open,
  container: c,
  onToggle,
  onUpdateContainer,
}) => (
  <div className="rounded-lg border border-[#2a2e37] bg-[#191b20] overflow-hidden min-w-0">
    <button
      type="button"
      onClick={onToggle}
      className="w-full px-2.5 py-2 flex items-center justify-between text-left hover:bg-[#21242b] transition-colors min-w-0"
    >
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#eceef2] min-w-0 truncate">
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-[#6c7484] shrink-0" />
        )}
        <span className="truncate">{ROLE_DISPLAY.container}</span>
      </span>
    </button>

    {open && (
      <div className="px-2 pb-2.5 pt-2 border-t border-[#252830] bg-[#15171c] min-w-0">
        <div className="ml-1.5 pl-2.5 border-l border-[#2e323d] space-y-2.5 min-w-0">
        <div className="grid grid-cols-2 gap-1.5 min-w-0">
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Pad X</span>
            <input
              type="number"
              min={0}
              max={64}
              value={c.paddingX}
              onChange={(e) => onUpdateContainer({ paddingX: Number(e.target.value) || 0 }, false)}
              onBlur={() => onUpdateContainer({ paddingX: c.paddingX }, true)}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Pad Y</span>
            <input
              type="number"
              min={0}
              max={64}
              value={c.paddingY}
              onChange={(e) => onUpdateContainer({ paddingY: Number(e.target.value) || 0 }, false)}
              onBlur={() => onUpdateContainer({ paddingY: c.paddingY }, true)}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Margin X</span>
            <input
              type="number"
              min={0}
              max={48}
              value={c.marginX ?? 0}
              onChange={(e) => onUpdateContainer({ marginX: Math.max(0, Number(e.target.value) || 0) }, false)}
              onBlur={() => onUpdateContainer({ marginX: c.marginX ?? 0 }, true)}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Margin Y</span>
            <input
              type="number"
              min={0}
              max={48}
              value={c.marginY ?? 0}
              onChange={(e) => onUpdateContainer({ marginY: Math.max(0, Number(e.target.value) || 0) }, false)}
              onBlur={() => onUpdateContainer({ marginY: c.marginY ?? 0 }, true)}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Para gap</span>
            <input
              type="number"
              min={0}
              max={48}
              value={c.paragraphGap}
              onChange={(e) => onUpdateContainer({ paragraphGap: Number(e.target.value) || 0 }, false)}
              onBlur={() => onUpdateContainer({ paragraphGap: c.paragraphGap }, true)}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Align</span>
            <select
              value={c.textAlign || 'left'}
              onChange={(e) => onUpdateContainer({ textAlign: e.target.value as TextAlignKind }, true)}
              className="studio-input text-[11px]"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
              <option value="justify">Justify</option>
            </select>
          </label>
        </div>

        <div className="pt-2 border-t border-[#262932]">
          <ThermalBorderControls
            style={c.borderStyle}
            width={c.borderWidth}
            color={c.borderColor}
            sides={c.borderSides}
            radius={c.borderRadius}
            onChange={(patch, commit) => onUpdateContainer(patch, commit)}
          />
        </div>

        <label className="flex items-center justify-between gap-2 text-[11px] text-[#d5d9e2] cursor-pointer min-w-0">
          <span className="truncate">Inverted dark block</span>
          <input
            type="checkbox"
            checked={c.backgroundColor === '#000000' || c.backgroundColor === '#111214'}
            onChange={(e) => onUpdateContainer({ backgroundColor: e.target.checked ? '#000000' : '#ffffff' }, true)}
            className="accent-[#e85d2a] shrink-0"
          />
        </label>
        </div>
      </div>
    )}
  </div>
);
