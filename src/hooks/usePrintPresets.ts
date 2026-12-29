import { useCallback, useEffect, useState } from 'react';
import type { DitherMode } from '../types/studio';
import { downloadBlob } from '../utils/storage';
import {
  buildPresetFilename,
  createPrintPreset,
  loadPrintPresets,
  parseImportedPrintPreset,
  savePrintPresets,
  type PrintPreset,
} from '../utils/printPresets';

interface UsePrintPresetsOptions {
  open: boolean;
  onApplySettings: (preset: PrintPreset) => void;
  onToast: (msg: string) => void;
}

export function usePrintPresets({ open, onApplySettings, onToast }: UsePrintPresetsOptions) {
  const [presets, setPresets] = useState<PrintPreset[]>(() => loadPrintPresets());

  useEffect(() => {
    if (open) {
      setPresets(loadPrintPresets());
    }
  }, [open]);

  const handleSavePreset = useCallback(
    (
      name: string,
      settings: {
        copies: number;
        density: number;
        speed: number;
        dither: DitherMode;
        split: { enabled: boolean; count: number; pageWidthMm: number };
      }
    ) => {
      const preset = createPrintPreset(name, settings);
      setPresets((prev) => {
        const next = [preset, ...prev];
        savePrintPresets(next);
        return next;
      });
      onToast(`Saved print preset "${preset.name}"`);
    },
    [onToast]
  );

  const handleExportPreset = useCallback(
    (preset: PrintPreset) => {
      const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
      downloadBlob(blob, buildPresetFilename(preset.name));
      onToast(`Exported preset "${preset.name}"`);
    },
    [onToast]
  );

  const handleImportPresetFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const imported = parseImportedPrintPreset(text);
        setPresets((prev) => {
          const next = [imported, ...prev];
          savePrintPresets(next);
          return next;
        });
        onApplySettings(imported);
        onToast(`Imported and applied "${imported.name}"`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onToast(`Import failed: ${msg}`);
      }
    },
    [onApplySettings, onToast]
  );

  const handleApplyPreset = useCallback(
    (preset: PrintPreset) => {
      onApplySettings(preset);
      onToast(`Applied preset "${preset.name}"`);
    },
    [onApplySettings, onToast]
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setPresets((prev) => {
        const next = prev.filter((p) => p.id !== id);
        savePrintPresets(next);
        return next;
      });
      onToast('Deleted print preset');
    },
    [onToast]
  );

  return {
    presets,
    handleSavePreset,
    handleExportPreset,
    handleImportPresetFile,
    handleApplyPreset,
    handleDeletePreset,
  };
}
