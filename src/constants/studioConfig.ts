import type { BarcodeFormat, ShapeDash } from '../types/studio';

/** Responsive & canvas viewport constants. */
export const NARROW_BREAKPOINT_PX = 900;
export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 6.0;
export const ZOOM_STEP_FACTOR = 1.25;

/** Pointer / touch long-press interaction timings and thresholds. */
export const PRINT_LONG_PRESS_MS = 600;
export const FIT_LOCK_LONG_PRESS_MS = 550;
export const ELEMENT_LONG_PRESS_MS = 480;
export const LONG_PRESS_TOLERANCE_PX = 8;
export const FLOATING_TOOLBAR_AUTO_HIDE_MS = 1500;

/** Panel sizing bounds (px). */
export const MIN_BOTTOM_PANEL_HEIGHT_PX = 150;
export const MAX_BOTTOM_PANEL_HEIGHT_PX = 850;
export const MAX_LABEL_HEIGHT_MM = 200;

/** Built-in font families and symbology/shape configuration lists. */
export const BUILTIN_FONTS: readonly string[] = [
  'Plus Jakarta Sans',
  'Helvetica',
  'IBM Plex Mono',
  'Georgia',
  'Courier New',
  'Arial Black',
];

export const BARCODE_FORMATS: readonly BarcodeFormat[] = [
  'code128',
  'code39',
  'ean13',
  'ean8',
  'upca',
  'itf',
  'qr',
];

export const SHAPE_DASH_OPTIONS: readonly ShapeDash[] = [
  'solid',
  'dashed',
  'dotted',
  'dashdot',
  'none',
];

/** Thermal print legibility and layout defaults. */
export const MIN_TEXT_LEGIBILITY_MM = 1.8;
export const MIN_LIGHT_TEXT_MM = 2.4;
export const MIN_LIGHT_WEIGHT = 500;
export const FIT_WIDTH_MARGIN_MM = 1;
export const DEFAULT_STEP_MM = 0.5;
export const BORDER_WIDTH_DOTS_RANGE: readonly [number, number] = [1, 12];

/** Local/session storage keys for inspector decoration clipboard. */
export const STYLE_CLIPBOARD_KEY = 'fichero_deco_clipboard_v1';

/** Left rail tab identifiers and display labels. */
export type LeftRailTabId = 'sheet' | 'add' | 'catalogue' | 'snippets';

export const LEFT_RAIL_TITLES: Record<LeftRailTabId, string> = {
  sheet: 'Sheet Setup',
  add: 'Add Element',
  catalogue: 'Vendor Catalogue',
  snippets: 'Snippets & Clipboard',
};
