import { MAX_WIDTH_MM, type DitherMode } from '../types/studio';
import { normalizeDitherMode } from '../engine/thermal/dithering';
import { clamp } from './storage';

export const PRINT_PRESETS_STORAGE_KEY = 'fichero_print_presets_v1';
export const MAX_RECOMMENDED_ROLL_M = 3.5;

export interface PrintSplitSettings {
  enabled: boolean;
  count: number;
  pageWidthMm: number;
}

export interface PrintPreset {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  copies: number;
  density: number;
  speed: number;
  dither: DitherMode;
  split: PrintSplitSettings;
}

export function loadPrintPresets(): PrintPreset[] {
  try {
    const raw = localStorage.getItem(PRINT_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizePreset(item))
      .filter((p): p is PrintPreset => p !== null);
  } catch {
    return [];
  }
}

export function savePrintPresets(presets: PrintPreset[]): void {
  try {
    localStorage.setItem(PRINT_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

export function createPrintPreset(
  name: string,
  settings: {
    copies: number;
    density: number;
    speed: number;
    dither: DitherMode;
    split: PrintSplitSettings;
  }
): PrintPreset {
  const cleanName = name.trim() || `Preset ${new Date().toLocaleDateString()}`;
  return {
    version: 1,
    id: `pp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    createdAt: Date.now(),
    copies: Math.round(clamp(settings.copies, 1, 200)),
    density: Math.round(clamp(settings.density, 1, 10)),
    speed: Math.round(clamp(settings.speed, 1, 5)),
    dither: normalizeDitherMode(settings.dither, 'floyd'),
    split: {
      enabled: Boolean(settings.split.enabled),
      count: Math.round(clamp(settings.split.count, 1, 24)),
      pageWidthMm: Math.round(clamp(settings.split.pageWidthMm, 10, MAX_WIDTH_MM) * 10) / 10,
    },
  };
}

function sanitizePreset(raw: unknown): PrintPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const splitRaw = (obj.split && typeof obj.split === 'object' ? obj.split : {}) as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!name) return null;

  const copies = Number(obj.copies);
  const density = Number(obj.density);
  const speed = Number(obj.speed);
  const splitCount = Number(splitRaw.count);
  const pageWidthMm = Number(splitRaw.pageWidthMm);

  return {
    version: 1,
    id: typeof obj.id === 'string' && obj.id ? obj.id : `pp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
    copies: Number.isFinite(copies) ? Math.round(clamp(copies, 1, 200)) : 1,
    density: Number.isFinite(density) ? Math.round(clamp(density, 1, 10)) : 6,
    speed: Number.isFinite(speed) ? Math.round(clamp(speed, 1, 5)) : 3,
    dither: normalizeDitherMode(obj.dither, 'floyd'),
    split: {
      enabled: Boolean(splitRaw.enabled),
      count: Number.isFinite(splitCount) ? Math.round(clamp(splitCount, 1, 24)) : 2,
      pageWidthMm: Number.isFinite(pageWidthMm) ? Math.round(clamp(pageWidthMm, 10, MAX_WIDTH_MM) * 10) / 10 : 50,
    },
  };
}

export function parseImportedPrintPreset(rawText: string): PrintPreset {
  const parsed = JSON.parse(rawText);
  const preset = sanitizePreset(parsed);
  if (!preset) {
    throw new Error('Invalid print preset file. Expected name and print settings JSON.');
  }
  return {
    ...preset,
    id: `pp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };
}

export function buildPresetFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `fichero-preset-${slug || 'print'}.json`;
}
