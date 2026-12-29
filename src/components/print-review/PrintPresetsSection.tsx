import React, { useRef, useState } from 'react';
import { BookmarkPlus, Download, Trash2, Upload } from 'lucide-react';
import type { PrintPreset } from '../../utils/printPresets';

export interface PrintPresetsSectionProps {
  presets: PrintPreset[];
  compact?: boolean;
  onSavePreset: (name: string) => void;
  onExportPreset: (preset: PrintPreset) => void;
  onImportPresetFile: (file: File) => void;
  onApplyPreset: (preset: PrintPreset) => void;
  onDeletePreset: (id: string) => void;
}

export const PrintPresetsSection: React.FC<PrintPresetsSectionProps> = ({
  presets,
  compact = false,
  onSavePreset,
  onExportPreset,
  onImportPresetFile,
  onApplyPreset,
  onDeletePreset,
}) => {
  const [presetName, setPresetName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = () => {
    onSavePreset(presetName);
    setPresetName('');
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-2.5 pt-3 border-t border-[#292c34]'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#eceef2]">Print Presets</span>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2] flex items-center gap-1 transition-colors"
        >
          <Upload className="w-3 h-3 text-[#e85d2a]" />
          Import
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportPresetFile(file);
            e.target.value = '';
          }}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
          placeholder="Preset name…"
          className="studio-input text-[11px] flex-1 min-w-0"
        />
        <button
          type="button"
          onClick={handleSave}
          title="Save current print settings as preset"
          className="min-h-[34px] px-2.5 rounded-md bg-[#262932] hover:bg-[#e85d2a] text-white text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          Save
        </button>
      </div>

      {presets.length > 0 && (
        <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-0.5">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="p-2 rounded-md bg-[#111214] border border-[#262932] flex items-center justify-between gap-1.5"
            >
              <button
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="min-w-0 flex-1 text-left group"
                title="Apply print preset"
              >
                <div className="text-[11px] font-medium text-[#eceef2] group-hover:text-[#ff9369] truncate">
                  {preset.name}
                </div>
                <div className="text-[9.5px] font-mono text-[#7f8796] tabular-nums truncate">
                  D{preset.density} S{preset.speed} · {preset.copies}×
                  {preset.split.enabled ? ` · Split ${preset.split.count} (${preset.split.pageWidthMm}mm)` : ''}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onExportPreset(preset)}
                title="Export preset JSON"
                aria-label={`Export ${preset.name}`}
                className="p-1 rounded text-[#8e96a6] hover:text-white hover:bg-[#262932] shrink-0"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeletePreset(preset.id)}
                title="Delete preset"
                aria-label={`Delete ${preset.name}`}
                className="p-1 rounded text-[#7f8796] hover:text-[#e85d2a] shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
