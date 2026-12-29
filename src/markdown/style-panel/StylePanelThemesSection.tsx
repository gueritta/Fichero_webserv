import React, { useState } from 'react';
import { RotateCcw, Save, Trash2 } from 'lucide-react';
import type { MarkdownPreset } from '../types';

export interface StylePanelThemesSectionProps {
  themeId: string;
  presets: MarkdownPreset[];
  onApplyPreset: (preset: MarkdownPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onResetAll: () => void;
}

export const StylePanelThemesSection: React.FC<StylePanelThemesSectionProps> = ({
  themeId,
  presets,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onResetAll,
}) => {
  const [presetName, setPresetName] = useState('');
  const [showSaveRow, setShowSaveRow] = useState(false);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 min-w-0 flex-nowrap">
        <span className="text-[12px] font-semibold text-[#eceef2] min-w-0 truncate">Themes</span>
        <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setShowSaveRow((s) => !s)}
            className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2] flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <Save className="w-3 h-3 shrink-0" /> Save
          </button>
          <button
            type="button"
            onClick={onResetAll}
            title="Reset styles to default"
            className="p-1 rounded text-[#98a0ae] hover:text-white hover:bg-[#262932] shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showSaveRow && (
        <div className="flex gap-1.5">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Custom theme name"
            className="studio-input text-[12px]"
          />
          <button
            type="button"
            onClick={() => {
              const name = presetName.trim();
              if (!name) return;
              onSaveCustomPreset(name);
              setPresetName('');
              setShowSaveRow(false);
            }}
            className="px-3 py-1 rounded bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11px] font-medium whitespace-nowrap"
          >
            Save
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {presets.map((p) => {
          const active = themeId === p.id;
          return (
            <div key={p.id} className="relative group">
              <button
                type="button"
                onClick={() => onApplyPreset(p)}
                className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors ${
                  active
                    ? 'bg-[#e85d2a]/15 border-[#e85d2a] text-white'
                    : 'bg-[#1e2026] border-[#2b2e37] text-[#d5d9e2] hover:bg-[#262932]'
                }`}
              >
                <div className="text-[11px] font-semibold truncate pr-4">{p.name}</div>
                <div className="text-[10px] text-[#8e96a6] truncate">
                  {p.isCustom ? 'Custom preset' : p.description.split('.')[0]}
                </div>
              </button>
              {p.isCustom && (
                <button
                  type="button"
                  title="Delete custom preset"
                  onClick={() => onDeleteCustomPreset(p.id)}
                  className="absolute top-1.5 right-1.5 p-1 rounded text-[#7f8796] hover:text-[#e85d2a]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
