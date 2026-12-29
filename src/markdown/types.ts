export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; label: InlineNode[]; blocked?: boolean };

export type TableAlign = 'left' | 'center' | 'right';

export type MdBlockNode =
  | { id: string; type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[]; raw: string }
  | { id: string; type: 'paragraph'; children: InlineNode[]; raw: string }
  | { id: string; type: 'blockquote'; children: MdBlockNode[]; raw: string }
  | { id: string; type: 'list'; ordered: boolean; items: InlineNode[][]; raw: string }
  | { id: string; type: 'code_block'; lang: string; value: string; raw: string }
  | { id: string; type: 'hr'; raw: string }
  | {
      id: string;
      type: 'table';
      headers: InlineNode[][];
      alignments: TableAlign[];
      rows: InlineNode[][][];
      raw: string;
    };

export type StyleTargetKey =
  | 'container'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'body'
  | 'blockquote'
  | 'code'
  | 'list'
  | 'table'
  | 'hr'
  | 'link';

export type BorderStyleKind = 'none' | 'solid' | 'dashed' | 'dotted' | 'double';
export type TextAlignKind = 'left' | 'center' | 'right' | 'justify';

export interface BorderSides {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export const DEFAULT_BORDER_SIDES: BorderSides = {
  top: true,
  right: true,
  bottom: true,
  left: true,
};

/** Discrete thermal-safe grey swatch ramp (no arbitrary hue pickers). */
export const THERMAL_GREY_SWATCHES = [
  { hex: '#000000', label: '100% Black' },
  { hex: '#262626', label: '85% Dark' },
  { hex: '#525252', label: '68% Charcoal' },
  { hex: '#808080', label: '50% Mid grey' },
  { hex: '#b3b3b3', label: '30% Light' },
  { hex: '#d9d9d9', label: '15% Pale' },
  { hex: '#ffffff', label: '0% White' },
] as const;

/* ----------------------------------------------------- Unified Box & Rule Decoration Schema */

export type LinePatternStyle =
  | 'solid'
  | 'dashed'
  | 'dotted'
  | 'double'
  | 'dash-dot'
  | 'wavy'
  | 'scissors';

export type FillPatternKind =
  | 'solid'
  | 'dither-ordered'
  | 'checkerboard'
  | 'hatch-diag'
  | 'hatch-cross'
  | 'dots';

export type CornerStyleKind = 'square' | 'chamfer' | 'rounded';
export type BarSpanKind = 'full' | 'content' | 'custom';
export type BarAlignKind = 'left' | 'center' | 'right';
export type LineCapKind = 'flat' | 'square' | 'rounded';

/** Discrete thermal density ramp (0–100%) mapped to 1-bit dithering. */
export const THERMAL_DENSITY_SWATCHES = [
  { grey: 100, label: '100%' },
  { grey: 75, label: '75%' },
  { grey: 50, label: '50%' },
  { grey: 25, label: '25%' },
  { grey: 15, label: '15%' },
  { grey: 0, label: '0%' },
] as const;

export const LINE_PATTERN_OPTIONS: Array<{ value: LinePatternStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'double', label: 'Double' },
  { value: 'dash-dot', label: 'Dash-Dot' },
  { value: 'wavy', label: 'Wavy' },
  { value: 'scissors', label: 'Scissors' },
];

export const FILL_PATTERN_OPTIONS: Array<{ value: FillPatternKind; label: string }> = [
  { value: 'dither-ordered', label: 'Ordered dither' },
  { value: 'solid', label: 'Solid' },
  { value: 'checkerboard', label: 'Checkerboard' },
  { value: 'hatch-diag', label: 'Diagonal hatch' },
  { value: 'hatch-cross', label: 'Cross hatch' },
  { value: 'dots', label: 'Dots' },
];

export interface RuleDecorationStyle {
  enabled: boolean;
  /** Integer dot thickness snapped to printer DPI (1–12 dots). */
  widthDots: number;
  style: LinePatternStyle;
  /** Custom [dash_dots, gap_dots] used when style is dashed or dotted. */
  dash: [number, number];
  /** 0–100% thermal ink density (100 = solid black, 0 = white). */
  grey: number;
  /** Gap/offset between rule/bar and text box in printer dots. */
  offsetDots: number;
  /** End cap style for rules and bars. */
  cap?: LineCapKind;
  /** Width span for horizontal bars (before/after). */
  span?: BarSpanKind;
  /** Custom width percentage (10–100) when span === 'custom'. */
  spanPercent?: number;
  /** Alignment for content/custom-width horizontal bars. */
  spanAlign?: BarAlignKind;
}

export interface BorderDecorationStyle extends RuleDecorationStyle {
  cornerStyle: CornerStyleKind;
  radiusDots: number;
  sides?: BorderSides;
}

export interface BackgroundFillStyle {
  enabled: boolean;
  /** 0–100% thermal density. */
  grey: number;
  pattern: FillPatternKind;
}

export interface BoxInsetsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface BoxMarginsMm {
  top: number;
  bottom: number;
}

/**
 * Reusable Box & Decoration block applied identically to every `.md` sub-element
 * (h1–h6, body/paragraph, table, list, blockquote, code, hr) and optionally container.
 */
export interface ElementDecoration {
  invert: boolean;
  background: BackgroundFillStyle;
  paddingMm: BoxInsetsMm;
  marginMm: BoxMarginsMm;
  border: BorderDecorationStyle;
  barLeft: RuleDecorationStyle;
  barRight: RuleDecorationStyle;
  barBefore: RuleDecorationStyle;
  barAfter: RuleDecorationStyle;
}

export function createDefaultRuleDecoration(
  overrides: Partial<RuleDecorationStyle> = {}
): RuleDecorationStyle {
  return {
    enabled: false,
    widthDots: 2,
    style: 'solid',
    dash: [4, 2],
    grey: 100,
    offsetDots: 4,
    cap: 'flat',
    span: 'full',
    spanPercent: 100,
    spanAlign: 'left',
    ...overrides,
  };
}

export function createDefaultBorderDecoration(
  overrides: Partial<BorderDecorationStyle> = {}
): BorderDecorationStyle {
  return {
    enabled: false,
    widthDots: 2,
    style: 'solid',
    dash: [4, 2],
    grey: 100,
    offsetDots: 0,
    cap: 'flat',
    cornerStyle: 'square',
    radiusDots: 0,
    sides: { ...DEFAULT_BORDER_SIDES },
    ...overrides,
  };
}

export function createDefaultElementDecoration(
  overrides: Partial<ElementDecoration> = {}
): ElementDecoration {
  return {
    invert: Boolean(overrides.invert),
    background: {
      enabled: false,
      grey: 15,
      pattern: 'dither-ordered',
      ...(overrides.background || {}),
    },
    paddingMm: {
      top: 0.5,
      right: 0.5,
      bottom: 0.5,
      left: 0.5,
      ...(overrides.paddingMm || {}),
    },
    marginMm: {
      top: 0.5,
      bottom: 0.5,
      ...(overrides.marginMm || {}),
    },
    border: createDefaultBorderDecoration(overrides.border),
    barLeft: createDefaultRuleDecoration({ widthDots: 4, offsetDots: 4, ...(overrides.barLeft || {}) }),
    barRight: createDefaultRuleDecoration({ widthDots: 4, offsetDots: 4, ...(overrides.barRight || {}) }),
    barBefore: createDefaultRuleDecoration({ widthDots: 1, offsetDots: 2, span: 'full', ...(overrides.barBefore || {}) }),
    barAfter: createDefaultRuleDecoration({ widthDots: 2, offsetDots: 2, span: 'full', ...(overrides.barAfter || {}) }),
  };
}

export type DynamicFlowMode = 'off' | 'wrap' | 'push';
export type DynamicUpdateTiming = 'live' | 'settle';

export interface MarkdownDynamicLayout {
  mode: DynamicFlowMode;
  timing: DynamicUpdateTiming;
  clearancePx: number;
}

export const DEFAULT_DYNAMIC_LAYOUT: MarkdownDynamicLayout = {
  mode: 'off',
  timing: 'live',
  clearancePx: 8,
};

export interface ElementStyleRule {
  fontFamily: string;
  fontSize: number; // px
  fontWeight: number; // 300..800
  lineHeight: number; // unitless
  letterSpacing: number; // em
  color: string;
  textAlign: TextAlignKind;
  marginTop: number; // px
  marginBottom: number; // px
  paddingX: number; // px
  paddingY: number; // px
  backgroundColor: string;
  borderWidth: number; // px
  borderStyle: BorderStyleKind;
  borderColor: string;
  borderSides?: BorderSides;
  borderRadius: number; // px
  accentWidth: number; // px (left or bottom accent bar)
  accentPosition: 'none' | 'left' | 'bottom';
  accentColor: string;
  /** Unified composable Box & Rule Decoration block (source of truth when set). */
  decoration?: ElementDecoration;
}

export interface ContainerStyleRule {
  maxWidth: number; // px
  paddingX: number; // px
  paddingY: number; // px
  marginX?: number; // px outer margin around border frame
  marginY?: number; // px outer margin around border frame
  paragraphGap: number; // px
  textAlign?: TextAlignKind; // default block alignment inside container
  backgroundColor: string;
  borderWidth: number; // px
  borderStyle: BorderStyleKind;
  borderColor: string;
  borderSides?: BorderSides;
  borderRadius: number; // px
  baseFontFamily: string;
  dynamic?: MarkdownDynamicLayout;
  /** Optional unified decoration block for the outer container/page box. */
  decoration?: ElementDecoration;
}

export interface MarkdownStyleConfig {
  themeId: string;
  container: ContainerStyleRule;
  elements: Record<Exclude<StyleTargetKey, 'container'>, ElementStyleRule>;
}

export interface MarkdownPreset {
  id: string;
  name: string;
  description: string;
  isCustom?: boolean;
  config: MarkdownStyleConfig;
}

export type BlockStyleOverride = Partial<ElementStyleRule>;

export interface MarkdownDetectionResult {
  hasMarkdown: boolean;
  score: number;
  features: string[];
}
