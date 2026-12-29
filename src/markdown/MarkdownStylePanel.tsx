import React from 'react';
import { Layers } from 'lucide-react';
import type {
  BlockStyleOverride,
  ContainerStyleRule,
  ElementStyleRule,
  MarkdownPreset,
  MarkdownStyleConfig,
  StyleTargetKey,
} from './types';
import { TARGET_LABELS } from './themes';
import { StylePanelThemesSection } from './style-panel/StylePanelThemesSection';
import { StylePanelContainerSection } from './style-panel/StylePanelContainerSection';
import { StylePanelElementSection } from './style-panel/StylePanelElementSection';

interface MarkdownStylePanelProps {
  styleConfig: MarkdownStyleConfig;
  presets: MarkdownPreset[];
  selectedTarget: StyleTargetKey;
  selectedBlockId: string | null;
  selectedBlockOverride: BlockStyleOverride | null;
  onSelectTarget: (target: StyleTargetKey) => void;
  onClearSelectedBlock: () => void;
  onUpdateContainer: (patch: Partial<ContainerStyleRule>) => void;
  onUpdateElement: (key: Exclude<StyleTargetKey, 'container'>, patch: Partial<ElementStyleRule>) => void;
  onResetBlockOverride: (blockId: string) => void;
  onApplyPreset: (preset: MarkdownPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onResetAll: () => void;
}

export const MarkdownStylePanel: React.FC<MarkdownStylePanelProps> = ({
  styleConfig,
  presets,
  selectedTarget,
  selectedBlockId,
  selectedBlockOverride,
  onSelectTarget,
  onClearSelectedBlock,
  onUpdateContainer,
  onUpdateElement,
  onResetBlockOverride,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onResetAll,
}) => {
  const isIndividual = Boolean(selectedBlockId && selectedTarget !== 'container');
  const activeElementRule: ElementStyleRule | null =
    selectedTarget !== 'container'
      ? {
          ...styleConfig.elements[selectedTarget],
          ...(isIndividual && selectedBlockOverride ? selectedBlockOverride : {}),
        }
      : null;

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#17181c] p-4 space-y-5">
      <StylePanelThemesSection
        themeId={styleConfig.themeId}
        presets={presets}
        onApplyPreset={onApplyPreset}
        onSaveCustomPreset={onSaveCustomPreset}
        onDeleteCustomPreset={onDeleteCustomPreset}
        onResetAll={onResetAll}
      />

      {/* ELEMENT SCOPE PICKER */}
      <div className="pt-4 border-t border-[#292c34] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#eceef2] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#e85d2a]" />
            {isIndividual ? `Block Override (${selectedTarget.toUpperCase()})` : 'Global Element Style'}
          </span>
          {isIndividual && (
            <button
              type="button"
              onClick={onClearSelectedBlock}
              className="text-[10px] text-[#e85d2a] hover:text-[#f26c3b]"
            >
              Switch to global
            </button>
          )}
        </div>

        {isIndividual && selectedBlockId && (
          <div className="p-2 rounded bg-[#231d19] border border-[#5a3926] flex items-center justify-between gap-2 text-[10px] text-[#f0c7a8]">
            <span>Editing selected block only</span>
            {selectedBlockOverride && Object.keys(selectedBlockOverride).length > 0 && (
              <button
                type="button"
                onClick={() => onResetBlockOverride(selectedBlockId)}
                className="underline text-[#ffd8be] whitespace-nowrap"
              >
                Reset block
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1">
          {TARGET_LABELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onClearSelectedBlock();
                onSelectTarget(item.key);
              }}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                !isIndividual && selectedTarget === item.key
                  ? 'bg-[#e85d2a] text-white'
                  : 'bg-[#1e2026] text-[#98a0ae] hover:text-white hover:bg-[#2a2d36]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {selectedTarget === 'container' && (
        <StylePanelContainerSection
          container={styleConfig.container}
          onUpdateContainer={onUpdateContainer}
        />
      )}

      {selectedTarget !== 'container' && activeElementRule && (
        <StylePanelElementSection
          target={selectedTarget}
          rule={activeElementRule}
          onUpdate={(patch) => onUpdateElement(selectedTarget, patch)}
        />
      )}
    </div>
  );
};
