import type { ElementDecoration, MarkdownStyleConfig, StyleTargetKey } from '../markdown/types';

export const MAX_WIDTH_MM = 210;
export const HEAD_WIDTH_MM = 216; // Physical FICHERO_6181 thermal head width (mm)
export const NATIVE_PRINTER_DPI = 203;
export const DOTS_PER_MM = NATIVE_PRINTER_DPI / 25.4; // ~7.9921 dots/mm (true 203 DPI pitch)
export const MAX_WIDTH_DOTS = 1648; // Hard FICHERO_6181 head width — NEVER exceed (1678 locks up head!)
export const MAX_SAFE_DOTS = MAX_WIDTH_DOTS;
export const MAX_WIDTH_BYTES = MAX_WIDTH_DOTS / 8; // 206 bytes/row (CE 00 in GS v 0)
export const MAX_BORDERLESS_MM = Math.floor((MAX_WIDTH_DOTS / DOTS_PER_MM) * 10) / 10; // 206.2 mm = exact 1648 dots
export const SCREEN_PX_PER_MM = 6;
export const MM_TO_PT = 72 / 25.4; // ~2.8346 pt/mm

export type DitherMode =
  | 'threshold'
  | 'floyd'
  | 'atkinson'
  | 'sierra-lite'
  | 'jjn'
  | 'bayer'
  | 'halftone'
  | 'noise';

export type HalftoneDotShape = 'circle' | 'diamond' | 'line';

export interface DitherOptions {
  /** Error diffusion strength (0..150, default 100) for floyd, atkinson, sierra-lite, jjn. */
  strength?: number;
  /** Alternate scan direction on odd rows for error diffusion models. */
  serpentine?: boolean;
  /** Bayer matrix size (2, 4, or 8, default 4). */
  bayerSize?: 2 | 4 | 8;
  /** Pattern/noise modulation spread (0..150, default 100) for bayer and noise. */
  spread?: number;
  /** Halftone screen cell size in dots (2..14, default 5). */
  dotSize?: number;
  /** Halftone screen angle in degrees (0..90, default 45). */
  angleDeg?: number;
  /** Halftone dot geometry ('circle' | 'diamond' | 'line', default 'circle'). */
  dotShape?: HalftoneDotShape;
  /** Deterministic RNG seed for reproducible noise dithering (default 1337). */
  seed?: number;
}
export type ElementType = 'text' | 'counter' | 'shape' | 'barcode' | 'image' | 'markdown' | 'svg' | 'ruler';
export type ShapeKind = 'line' | 'rect' | 'ellipse';
export type ShapeDash = 'solid' | 'dashed' | 'dotted' | 'dashdot' | 'none';
export type BarcodeFormat = 'code128' | 'code39' | 'ean13' | 'ean8' | 'upca' | 'itf' | 'qr';
export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type ImageFilterPreset = 'none' | 'bw' | 'sharpen' | 'posterize';
export type ImageToolTab = 'transform' | 'crop' | 'cutout' | 'adjust' | 'filter' | 'more';
export type SvgColorMode = 'auto' | 'fill-only' | 'stroke-only' | 'outline';

export type CurvePoint = [number, number]; // normalized [in, out] in [0, 1]

export interface AssetRef {
  id: string; // content-addressed SHA-256 hash
  path: string; // server-relative e.g. assets/images/<hash>.png
  originalName: string;
  kind: 'font' | 'image' | 'svg' | 'markdown';
  hash: string;
  fallback?: string;
  missing?: boolean;
}

export interface FontRef {
  family: string;
  assetId?: string;
  path?: string;
  weight?: number;
  fallback?: string;
}

export interface ServerAssetRecord {
  id: string;
  path: string;
  url: string;
  kind: 'image' | 'font';
  originalName: string;
  mimeType: string;
  size: number;
  hash: string;
  ext: string;
  createdAt: number;
  referenced?: boolean;
}

export interface MissingAssetFlag {
  elementId: string;
  field: string;
  assetId?: string;
  path?: string;
  kind: string;
}

export interface ImageCrop {
  x: number; // source px
  y: number;
  w: number;
  h: number;
}

export type ImageCutoutPreset =
  | 'none'
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'trapezoid'
  | 'triangle'
  | 'diamond'
  | 'hexagon';

export interface CutoutPoint {
  x: number; // normalized [0..1] in element display-box space
  y: number;
}

export interface ImageCutout {
  shape: ImageCutoutPreset;
  /** Normalized polygon vertices [0..1] in element box space (drives live free-form editing & MD text wrap). */
  points?: CutoutPoint[];
  /** Corner radius ratio (0..0.5 of min side) when shape === 'rounded'. */
  radius?: number;
  /** Keep inside of the shape ('keep') or punch a hole out ('punch'). Defaults to 'keep'. */
  mode?: 'keep' | 'punch';
  /** Optional solid thermal outline stroke width along the cutout edge (mm). */
  outlineMm?: number;
}

export interface ImageDivideConfig {
  enabled: boolean;
  mode: 'grid' | 'tileSize';
  cols: number;
  rows: number;
  tileWmm: number; // <= 210
  tileHmm: number; // <= 400
  overlapMm: number; // bleed/overlap for taping
  regMarks: boolean; // corner cross registration marks on margin
  tileLabels: boolean; // row,col index on print margin
}

export interface ImageTextOverlay {
  enabled: boolean;
  text: string;
  sizeMm: number;
  yPct: number; // 0..100 vertical placement
  color: 'black' | 'white';
  bgBox: boolean;
}

export interface ImageAdjustments {
  curve: CurvePoint[];
  dither?: 'inherit' | DitherMode;
  ditherOptions?: DitherOptions;
  thresholdBias?: number; // -60..+60
  filter?: ImageFilterPreset;
  fit?: 'contain' | 'cover' | 'stretch';
  divide?: ImageDivideConfig;
  textOverlay?: ImageTextOverlay;
}

export type CutFeedHint = 'none' | 'cut' | 'feed' | 'perforate';

export interface BaseElement {
  id: string;
  type: ElementType;
  x: number; // mm
  y: number; // mm
  w: number; // mm
  h?: number; // mm
  angle?: number; // degrees
  locked?: boolean;
  visible?: boolean;
  zIndex?: number;
  invert?: boolean;
  opacity?: number; // 0..1 (default 1)
  /** Shared composable Box & Rule Decoration block across all element types. */
  decoration?: ElementDecoration;
  /** Optional thermal printer cut/feed hint surfaced in print/export review. */
  cutFeedHint?: CutFeedHint;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  size: number; // mm cap height approx
  font: string;
  fontRef?: FontRef;
  weight?: number; // 400..800
  tracking?: number; // mm letter spacing
  lineHeight?: number; // multiplier e.g. 1.2
  align: TextAlign;
  vAlign?: VerticalAlign;
  wrap?: boolean;
  shrinkToFit?: boolean;
  bold?: boolean;
  italic?: boolean;
  padding?: number; // mm
  border?: boolean;
  borderWidth?: number; // mm
  borderRadius?: number; // mm
  invert?: boolean;
}

export interface CounterElement extends BaseElement {
  type: 'counter';
  template: string; // supports {n}, {serial}, {date}, {time}
  prefix: string;
  suffix: string;
  start: number;
  step: number;
  padWidth: number;
  size: number; // mm
  font: string;
  fontRef?: FontRef;
  weight?: number;
  tracking?: number;
  lineHeight?: number;
  align: TextAlign;
  vAlign?: VerticalAlign;
  wrap?: boolean;
  shrinkToFit?: boolean;
  bold?: boolean;
  italic?: boolean;
  padding?: number;
  border?: boolean;
  borderWidth?: number;
  borderRadius?: number;
  invert?: boolean;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  kind: ShapeKind;
  h: number;
  stroke: number; // mm
  fill?: boolean;
  dashed?: boolean; // legacy on/off — prefer `dash`
  dash?: ShapeDash; // border style: solid / dashed / dotted / dashdot / none
  radius?: number; // mm for rect
}

export interface BarcodeElement extends BaseElement {
  type: 'barcode';
  h: number;
  data: string;
  format: BarcodeFormat;
  showText?: boolean;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  h: number;
  src: string; // data URL or /api/assets/images/<hash>.<ext>
  asset?: AssetRef;
  naturalW: number;
  naturalH: number;
  crop?: ImageCrop;
  cutout?: ImageCutout;
  mask?: string; // PNG data URL where opaque encodes erased alpha
  image: ImageAdjustments;
}

export interface MarkdownElement extends BaseElement {
  type: 'markdown';
  h: number;
  source: string;
  originalName?: string;
  styles: MarkdownStyleConfig;
  roleFonts?: Partial<Record<Exclude<StyleTargetKey, 'container'>, FontRef>>;
  asset?: AssetRef;
}

export interface SvgViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SvgElement extends BaseElement {
  type: 'svg';
  h: number;
  markup: string; // sanitized inline SVG markup
  originalName?: string;
  viewBox?: SvgViewBox;
  preserveAspectRatio: boolean;
  strokeWidthMm?: number; // 0 or undefined = preserve original
  colorMode: SvgColorMode;
  threshold: number; // 16..240
  dither: 'inherit' | DitherMode;
  rasterizeLock?: boolean;
  rasterDataUrl?: string; // optional flattened 1-bit snapshot when rasterizeLock is enabled
  asset?: AssetRef;
}

export type RulerUnit = 'cm' | 'inch' | 'pt' | 'px';
export type RulerOrientation = 'top' | 'bottom' | 'both';

export interface RulerElement extends BaseElement {
  type: 'ruler';
  h: number; // mm
  units: RulerUnit[];
  dpi: number;
  showDpiLegend: boolean;
  showUnitLabels: boolean;
  showNumbers: boolean;
  showBaseline: boolean;
  startOffsetMm: number;
  tickSide: RulerOrientation;
  strokeWidthMm: number;
  /** Dynamically copies media paper width (scene.label.w, x = 0) when media size changes. */
  matchMediaWidth: boolean;
  invert?: boolean;
}

export type SceneElement =
  | TextElement
  | CounterElement
  | ShapeElement
  | BarcodeElement
  | ImageElement
  | MarkdownElement
  | SvgElement
  | RulerElement;

export interface NupConfig {
  enabled: boolean;
  cols: number;
  rows: number;
  tileW: number; // mm
  tileH: number; // mm
  gutterMm: number;
  cutLines: boolean;
}

export interface LabelScene {
  label: {
    w: number; // mm (10..210)
    h: number; // mm (10..400)
  };
  bleed: boolean;
  /** Full-width 1648-dot (206 B/row, 216 mm head) edge-to-edge borderless raster print mode. */
  borderless?: boolean;
  dither: DitherMode;
  density: number; // 1..10 (10 FF 10 00 <d>)
  speed: number; // 1..5 (10 FF C0 <s>)
  nup: NupConfig;
  elements: SceneElement[];
}

export interface HistoryNode {
  id: string;
  parentId: string | null;
  label: string;
  timestamp: number;
  elementsJson: string;
  labelW: number;
  labelH: number;
  thumbUrl: string | null;
}

export interface Snippet {
  id: string;
  name: string;
  createdAt: number;
  elements: SceneElement[];
}

export interface PrintJob {
  id: string;
  timestamp: number;
  labelName: string;
  copies: number;
  density: number;
  speed: number;
  widthDots: number;
  heightDots: number;
  mode: 'single' | 'nup' | 'divide' | 'batch';
  status: 'queued' | 'printing' | 'paused' | 'sent' | 'exported' | 'aborted' | 'failed';
  note?: string;
  sceneJson: string;
  thumbUrl?: string;
  dpi?: number;
  pages?: number;
  totalBytes?: number;
  transport?: 'webble' | 'bridge' | 'local';
  dither?: DitherMode;
  startedAt?: number;
  finishedAt?: number;
  elapsedSec?: number;
}

export interface PrinterStatus {
  bridgeUrl: string;
  connected: boolean;
  lastChecked: number;
  lastError: string | null;
  model: string | null;
  firmware: string | null;
  serial: string | null;
  batteryPct: number | null;
  density: number | null;
  speed: number | null;
  shutTimeMin: number | null;
  batteryHistory: Array<{ t: number; pct: number }>;
  lowBatteryThreshold: number;
}

export interface RenderedTile {
  row: number;
  col: number;
  canvas: HTMLCanvasElement;
  widthDots: number;
  heightDots: number;
  wMm: number;
  hMm: number;
}

export interface RenderResult {
  canvas: HTMLCanvasElement; // 1-bit monochrome (black/white) preview or sheet
  inkCanvas: HTMLCanvasElement; // transparent bg + pure black ink for #ink layer
  widthDots: number;
  heightDots: number;
  isContactSheet: boolean;
  tiles?: RenderedTile[];
  histogram?: number[]; // 256 bins for currently selected image (raw before curve)
  warnings?: Record<string, string[]>; // elementId -> thermal safety warnings
  trimmedRegionMm?: { xMm: number; yMm: number; wMm: number; hMm: number };
}

export type LeftTab = 'add' | 'label' | 'catalogue' | 'snippets' | 'history' | 'queue';
export type InspectorMode = 'element' | 'sheet';
export type ToolDrawerTab = 'snippets' | 'jobs';
export type JobsSubTab = 'history' | 'queue';
export type BottomPanelTab = 'inspector' | 'layers';
export type TopPanelTab = 'monitor' | 'history' | 'queue' | 'terminal' | 'settings';
export type PreviewQuality = 'fast' | 'balanced' | 'high' | 'ultra';
export type InspectorTab = 'inspector' | 'layers';

export interface SheetPreset {
  id: string;
  name: string;
  w: number;
  h: number;
  rollLengthM?: number;
  density: number;
  speed: number;
  dither: DitherMode;
  bleed: boolean;
  borderless?: boolean;
  nup: NupConfig;
  builtin?: boolean;
  createdAt: number;
}

export interface RollTrackerState {
  rollId: string | null;
  rollName: string;
  widthMm: number;
  totalLengthMm: number;
  printedLengthMm: number;
  resetOnApply: boolean;
  lastResetAt: number;
}
