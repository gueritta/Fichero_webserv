import { MAX_LABEL_HEIGHT_MM } from '../constants/studioConfig';
import type { LabelScene, RollTrackerState, SheetPreset } from '../types/studio';
import type { SplitPlan } from './printSplitPdf';
import { clamp, loadSheetPresets, STORAGE_KEYS } from './storage';

export function getDefaultRollPresets(presets: SheetPreset[]): SheetPreset[] {
  return presets.filter((p) => typeof p.rollLengthM === 'number' && p.rollLengthM > 0);
}

export function createDefaultRollTracker(presets?: SheetPreset[]): RollTrackerState {
  const list = presets || loadSheetPresets();
  const firstRoll = getDefaultRollPresets(list)[0];
  if (firstRoll && firstRoll.rollLengthM) {
    return {
      rollId: firstRoll.id,
      rollName: firstRoll.name,
      widthMm: firstRoll.w,
      totalLengthMm: Math.round(firstRoll.rollLengthM * 1000),
      printedLengthMm: 0,
      resetOnApply: true,
      lastResetAt: Date.now(),
    };
  }
  return {
    rollId: 'sp_210x7450',
    rollName: 'Roll 210mm × 7.45m',
    widthMm: 210,
    totalLengthMm: 7450,
    printedLengthMm: 0,
    resetOnApply: true,
    lastResetAt: Date.now(),
  };
}

export function loadRollTracker(presets?: SheetPreset[]): RollTrackerState {
  const fallback = createDefaultRollTracker(presets);
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rollTracker);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<RollTrackerState>;
    const totalLengthMm = Number(parsed.totalLengthMm);
    const printedLengthMm = Number(parsed.printedLengthMm);
    const widthMm = Number(parsed.widthMm);
    if (!Number.isFinite(totalLengthMm) || totalLengthMm <= 0) return fallback;
    return {
      rollId: typeof parsed.rollId === 'string' ? parsed.rollId : null,
      rollName: typeof parsed.rollName === 'string' && parsed.rollName.trim() ? parsed.rollName.trim() : fallback.rollName,
      widthMm: Number.isFinite(widthMm) && widthMm > 0 ? clamp(widthMm, 10, 210) : fallback.widthMm,
      totalLengthMm: Math.max(100, Math.round(totalLengthMm)),
      printedLengthMm: Number.isFinite(printedLengthMm) && printedLengthMm >= 0 ? Math.round(printedLengthMm * 10) / 10 : 0,
      resetOnApply: typeof parsed.resetOnApply === 'boolean' ? parsed.resetOnApply : true,
      lastResetAt: typeof parsed.lastResetAt === 'number' && Number.isFinite(parsed.lastResetAt) ? parsed.lastResetAt : Date.now(),
    };
  } catch {
    return fallback;
  }
}

export function saveRollTracker(state: RollTrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.rollTracker, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getRemainingLengthMm(state: RollTrackerState): number {
  return Math.max(0, state.totalLengthMm - state.printedLengthMm);
}

export function getShortageMm(state: RollTrackerState, requiredMm: number): number {
  return Math.max(0, requiredMm - (state.totalLengthMm - state.printedLengthMm));
}

export function computeSingleJobLengthMm(
  scene: LabelScene,
  copies: number,
  splitEnabled = false,
  splitPlan?: SplitPlan | null
): number {
  const safeCopies = Math.max(1, Math.round(copies) || 1);
  if (splitEnabled && splitPlan) {
    return Math.round(splitPlan.totalRollMm * 10) / 10;
  }
  if (scene.nup?.enabled) {
    const rows = Math.max(1, Math.min(10, Math.round(scene.nup.rows || 1)));
    const tileH = Math.max(8, Math.min(MAX_LABEL_HEIGHT_MM, scene.nup.tileH || 25));
    const gutter = Math.max(0, Math.min(10, scene.nup.gutterMm || 2));
    const sheetHmm = Math.min(MAX_LABEL_HEIGHT_MM, rows * tileH + (rows - 1) * gutter);
    return Math.round(sheetHmm * safeCopies * 10) / 10;
  }
  return Math.round(Math.max(0, scene.label.h) * safeCopies * 10) / 10;
}

export function formatLengthMm(mm: number): string {
  const safe = Math.max(0, mm);
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(2)} m`;
  }
  return `${Math.round(safe)} mm`;
}

export function formatLengthWithBoth(mm: number): string {
  const safe = Math.max(0, mm);
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(2)} m (${Math.round(safe).toLocaleString()} mm)`;
  }
  return `${Math.round(safe)} mm (${(safe / 1000).toFixed(2)} m)`;
}

export function applyRollPresetToTracker(
  prev: RollTrackerState,
  preset: SheetPreset,
  forceReset?: boolean
): RollTrackerState {
  const totalLengthMm =
    typeof preset.rollLengthM === 'number' && preset.rollLengthM > 0
      ? Math.round(preset.rollLengthM * 1000)
      : prev.totalLengthMm;
  const shouldReset = typeof forceReset === 'boolean' ? forceReset : prev.resetOnApply;
  return {
    ...prev,
    rollId: preset.id,
    rollName: preset.name,
    widthMm: preset.w,
    totalLengthMm,
    printedLengthMm: shouldReset ? 0 : prev.printedLengthMm,
    lastResetAt: shouldReset ? Date.now() : prev.lastResetAt,
  };
}
