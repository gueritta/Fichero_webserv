import React from 'react';
import type { ContainerStyleRule, TextAlignKind } from '../types';
import { MD_FONT_OPTIONS } from '../themes';
import {
  DynamicLayoutControls,
  ThermalBorderControls,
} from '../ThermalBorderControls';
import { ColorRow, SliderRow } from './StylePanelControls';

export interface StylePanelContainerSectionProps {
  container: ContainerStyleRule;
  onUpdateContainer: (patch: Partial<ContainerStyleRule>) => void;
}

export const StylePanelContainerSection: React.FC<StylePanelContainerSectionProps> = ({
  container,
  onUpdateContainer,
}) => (
  <div className="space-y-4 pt-3 border-t border-[#292c34]">
    <label className="block space-y-1">
      <span className="text-[11px] text-[#98a0ae]">Base font family</span>
      <select
        value={container.baseFontFamily}
        onChange={(e) => onUpdateContainer({ baseFontFamily: e.target.value })}
        className="studio-input"
      >
        {MD_FONT_OPTIONS.map((f) => (
          <option key={f} value={f}>{f}</option>
        ))}
      </select>
    </label>

    <SliderRow
      label="Max width"
      value={container.maxWidth}
      min={280}
      max={1040}
      step={10}
      unit="px"
      onChange={(maxWidth) => onUpdateContainer({ maxWidth })}
    />
    <SliderRow
      label="Horizontal padding"
      value={container.paddingX}
      min={8}
      max={72}
      step={2}
      unit="px"
      onChange={(paddingX) => onUpdateContainer({ paddingX })}
    />
    <SliderRow
      label="Vertical padding"
      value={container.paddingY}
      min={8}
      max={72}
      step={2}
      unit="px"
      onChange={(paddingY) => onUpdateContainer({ paddingY })}
    />
    <SliderRow
      label="Outer margin X"
      value={container.marginX ?? 0}
      min={0}
      max={48}
      step={2}
      unit="px"
      onChange={(marginX) => onUpdateContainer({ marginX })}
    />
    <SliderRow
      label="Outer margin Y"
      value={container.marginY ?? 0}
      min={0}
      max={48}
      step={2}
      unit="px"
      onChange={(marginY) => onUpdateContainer({ marginY })}
    />
    <SliderRow
      label="Paragraph gap"
      value={container.paragraphGap}
      min={0}
      max={40}
      step={2}
      unit="px"
      onChange={(paragraphGap) => onUpdateContainer({ paragraphGap })}
    />

    <div className="space-y-1">
      <span className="text-[11px] text-[#98a0ae]">Text alignment</span>
      <div className="grid grid-cols-4 gap-1">
        {(['left', 'center', 'right', 'justify'] as TextAlignKind[]).map((al) => (
          <button
            key={al}
            type="button"
            onClick={() => onUpdateContainer({ textAlign: al })}
            className={`py-1 rounded text-[11px] capitalize border transition-colors ${
              (container.textAlign || 'left') === al
                ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                : 'bg-[#1e2026] border-[#2f333d] text-[#98a0ae] hover:text-white'
            }`}
          >
            {al}
          </button>
        ))}
      </div>
    </div>

    <ColorRow
      label="Background color"
      value={container.backgroundColor}
      onChange={(backgroundColor) => onUpdateContainer({ backgroundColor })}
    />

    <div className="pt-2 border-t border-[#292c34]">
      <ThermalBorderControls
        style={container.borderStyle}
        width={container.borderWidth}
        color={container.borderColor}
        sides={container.borderSides}
        radius={container.borderRadius}
        onChange={(patch) => onUpdateContainer(patch)}
      />
    </div>

    <div className="pt-2 border-t border-[#292c34]">
      <DynamicLayoutControls
        value={container.dynamic}
        onChange={(dynamic) => onUpdateContainer({ dynamic })}
      />
    </div>
  </div>
);
