import type { LeftTab } from '../../types/studio';
import { MAX_BORDERLESS_MM, MAX_WIDTH_MM } from '../../types/studio';
import { MAX_LABEL_HEIGHT_MM } from '../../constants/studioConfig';

export const SIDEBAR_TABS: readonly { id: LeftTab; label: string }[] = [
  { id: 'add', label: 'Add' },
  { id: 'label', label: 'Label' },
  { id: 'snippets', label: 'Snippets' },
  { id: 'history', label: 'History' },
  { id: 'queue', label: 'Queue' },
];

export const LABEL_PRESETS: readonly { label: string; w: number; h: number; borderless?: boolean }[] = [
  { label: '216mm · 1648d', w: MAX_BORDERLESS_MM, h: 80, borderless: true },
  { label: '210×297 · 7.45m', w: 210, h: 297 },
  { label: '57×80 · 18m', w: 57, h: 80 },
  { label: '50×40', w: 50, h: 40 },
  { label: '50×30', w: 50, h: 30 },
  { label: '50×80', w: 50, h: 80 },
  { label: '16×40', w: 16, h: 40 },
];

export const LABEL_WIDTH_RANGE = { min: 10, max: MAX_WIDTH_MM, step: 1 } as const;
export const LABEL_HEIGHT_RANGE = { min: 10, max: MAX_LABEL_HEIGHT_MM, step: 1 } as const;
export const DENSITY_RANGE = { min: 1, max: 10 } as const;
export const SPEED_RANGE = { min: 1, max: 5 } as const;

export const NUP_BOUNDS = {
  cols: { min: 1, max: 4, fallback: 1 },
  rows: { min: 1, max: 8, fallback: 1 },
  tileW: { min: 8, max: MAX_WIDTH_MM, fallback: 16 },
  tileH: { min: 8, max: MAX_LABEL_HEIGHT_MM, fallback: 20 },
  gutterMm: { min: 0, max: 8, step: 0.5, fallback: 0 },
} as const;
