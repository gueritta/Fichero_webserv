import type React from 'react';
import {
  createDefaultElementDecoration,
  DEFAULT_BORDER_SIDES,
  DEFAULT_DYNAMIC_LAYOUT,
  THERMAL_GREY_SWATCHES,
  type BorderSides,
  type BorderStyleKind,
  type ElementDecoration,
  type ElementStyleRule,
  type LinePatternStyle,
  type MarkdownPreset,
  type MarkdownStyleConfig,
  type StyleTargetKey,
} from './types';

export function hexToLuma(hex: string): number {
  const c = (hex || '').trim().toLowerCase();
  if (c === '#000' || c === '#000000' || c === 'black') return 0;
  if (c === '#fff' || c === '#ffffff' || c === 'white') return 255;
  const m = c.match(/^#([0-9a-f]{6})$/i);
  if (!m) return 0;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Snap any CSS color to the nearest discrete thermal-safe grey swatch. */
export function snapToThermalGrey(color: string): string {
  const target = hexToLuma(color);
  let best: string = THERMAL_GREY_SWATCHES[0].hex;
  let bestDiff = Infinity;
  for (const sw of THERMAL_GREY_SWATCHES) {
    const diff = Math.abs(hexToLuma(sw.hex) - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = sw.hex;
    }
  }
  return best;
}

export function resolveBorderSides(sides?: BorderSides): BorderSides {
  return sides ? { ...sides } : { ...DEFAULT_BORDER_SIDES };
}

export function hexToGrey(color: string): number {
  const c = (color || '').trim().toLowerCase();
  if (!c || c === 'transparent' || c === 'none') return 0;
  return Math.round(Math.max(0, Math.min(100, (1 - hexToLuma(c) / 255) * 100)));
}

export function greyToHex(grey: number): string {
  const g = Math.max(0, Math.min(100, grey));
  const v = Math.round((1 - g / 100) * 255);
  const h = v.toString(16).padStart(2, '0');
  return `#${h}${h}${h}`;
}

function legacyLineStyle(style: BorderStyleKind): LinePatternStyle {
  if (style === 'none') return 'solid';
  return style;
}

function toLegacyBorderStyle(style: LinePatternStyle, enabled: boolean): BorderStyleKind {
  if (!enabled) return 'none';
  if (style === 'solid' || style === 'dashed' || style === 'dotted' || style === 'double') return style;
  if (style === 'dash-dot' || style === 'scissors') return 'dashed';
  return 'solid';
}

/**
 * Resolves a complete, normalized ElementDecoration from an ElementStyleRule.
 * If rule.decoration exists, missing nested fields are filled safely.
 * Otherwise derives an equivalent decoration from legacy border/accent/fill fields.
 */
export function resolveElementDecoration(
  rule: ElementStyleRule,
  role?: Exclude<StyleTargetKey, 'container'>,
  containerBg?: string
): ElementDecoration {
  if (rule.decoration) {
    const d = rule.decoration;
    return createDefaultElementDecoration({
      invert: Boolean(d.invert),
      background: {
        enabled: Boolean(d.background?.enabled),
        grey: typeof d.background?.grey === 'number' ? d.background.grey : 15,
        pattern: d.background?.pattern || 'dither-ordered',
      },
      paddingMm: {
        top: typeof d.paddingMm?.top === 'number' ? d.paddingMm.top : 0.5,
        right: typeof d.paddingMm?.right === 'number' ? d.paddingMm.right : 0.5,
        bottom: typeof d.paddingMm?.bottom === 'number' ? d.paddingMm.bottom : 0.5,
        left: typeof d.paddingMm?.left === 'number' ? d.paddingMm.left : 0.5,
      },
      marginMm: {
        top: typeof d.marginMm?.top === 'number' ? d.marginMm.top : 0.5,
        bottom: typeof d.marginMm?.bottom === 'number' ? d.marginMm.bottom : 0.5,
      },
      border: {
        ...d.border,
        widthDots: Math.max(1, Math.min(12, Math.round(d.border?.widthDots ?? 2))),
        dash: Array.isArray(d.border?.dash) && d.border.dash.length === 2 ? [Math.max(1, d.border.dash[0]), Math.max(1, d.border.dash[1])] : [4, 2],
        grey: typeof d.border?.grey === 'number' ? d.border.grey : 100,
        cornerStyle: d.border?.cornerStyle || ((d.border?.radiusDots ?? 0) > 0 ? 'rounded' : 'square'),
        radiusDots: Math.max(0, Math.round(d.border?.radiusDots ?? 0)),
        sides: resolveBorderSides(d.border?.sides),
      },
      barLeft: { ...d.barLeft },
      barRight: { ...d.barRight },
      barBefore: { ...d.barBefore },
      barAfter: { ...d.barAfter },
    });
  }

  // Derive cleanly from legacy ElementStyleRule properties
  const pxToMm = (px: number) => Math.round(Math.max(0, (px || 0) * 0.14) * 2) / 2;
  const containerIsDark = Boolean(containerBg && containerBg !== 'transparent' && hexToLuma(containerBg) < 85);
  const bgLuma = rule.backgroundColor && rule.backgroundColor !== 'transparent' ? hexToLuma(rule.backgroundColor) : 255;
  const isInvert = !containerIsDark && rule.backgroundColor !== 'transparent' && rule.backgroundColor !== '' && bgLuma < 85;
  const hasShade = !containerIsDark && rule.backgroundColor !== 'transparent' && rule.backgroundColor !== '' && !isInvert && bgLuma < 248;
  const hasBorder = rule.borderStyle !== 'none' && (rule.borderWidth || 0) > 0 && role !== 'hr';
  const isHr = role === 'hr';

  return createDefaultElementDecoration({
    invert: isInvert,
    background: {
      enabled: hasShade,
      grey: hasShade ? Math.max(10, Math.min(75, hexToGrey(rule.backgroundColor))) : 15,
      pattern: 'dither-ordered',
    },
    paddingMm: {
      top: pxToMm(rule.paddingY),
      right: pxToMm(rule.paddingX),
      bottom: pxToMm(rule.paddingY),
      left: pxToMm(rule.paddingX),
    },
    marginMm: {
      top: pxToMm(rule.marginTop),
      bottom: pxToMm(rule.marginBottom),
    },
    border: {
      enabled: hasBorder,
      widthDots: Math.max(1, Math.min(12, Math.round(rule.borderWidth || 1))),
      style: legacyLineStyle(rule.borderStyle),
      dash: [4, 2],
      grey: hasBorder ? Math.max(15, hexToGrey(rule.borderColor || '#000000')) : 100,
      offsetDots: 0,
      cap: 'flat',
      cornerStyle: (rule.borderRadius || 0) > 0 ? 'rounded' : 'square',
      radiusDots: Math.max(0, Math.round((rule.borderRadius || 0) * 0.8)),
      sides: resolveBorderSides(rule.borderSides),
    },
    barLeft: {
      enabled: rule.accentPosition === 'left' && (rule.accentWidth || 0) > 0,
      widthDots: Math.max(1, Math.min(12, Math.round(rule.accentWidth || 3))),
      style: 'solid',
      dash: [4, 2],
      grey: rule.accentPosition === 'left' ? Math.max(25, hexToGrey(rule.accentColor || '#000000')) : 100,
      offsetDots: 4,
      cap: 'flat',
    },
    barRight: {
      enabled: false,
      widthDots: 3,
      style: 'solid',
      dash: [4, 2],
      grey: 100,
      offsetDots: 4,
      cap: 'flat',
    },
    barBefore: {
      enabled: false,
      widthDots: 1,
      style: 'solid',
      dash: [4, 2],
      grey: 100,
      offsetDots: 2,
      cap: 'flat',
      span: 'full',
      spanPercent: 100,
      spanAlign: 'left',
    },
    barAfter: {
      enabled: isHr || (rule.accentPosition === 'bottom' && (rule.accentWidth || 0) > 0),
      widthDots: Math.max(1, Math.min(12, Math.round((isHr ? rule.borderWidth : rule.accentWidth) || 2))),
      style: isHr ? legacyLineStyle(rule.borderStyle) : 'solid',
      dash: [4, 2],
      grey: Math.max(20, hexToGrey((isHr ? rule.borderColor : rule.accentColor) || '#000000')),
      offsetDots: 2,
      cap: 'flat',
      span: 'full',
      spanPercent: 100,
      spanAlign: 'left',
    },
  });
}

/** Keep legacy CSS fields mirrored when updating decoration so HTML preview/export stays synced. */
export function syncLegacyFromDecoration(
  rule: ElementStyleRule,
  deco: ElementDecoration
): ElementStyleRule {
  const mmToPx = (mm: number) => Math.round(Math.max(0, mm) / 0.14);
  const bgHex = deco.invert
    ? '#000000'
    : deco.background.enabled
      ? greyToHex(deco.background.grey)
      : 'transparent';
  const textHex = deco.invert ? '#ffffff' : '#000000';
  const accentPos: ElementStyleRule['accentPosition'] = deco.barLeft.enabled
    ? 'left'
    : deco.barAfter.enabled
      ? 'bottom'
      : 'none';
  const activeAccent = deco.barLeft.enabled ? deco.barLeft : deco.barAfter;

  return {
    ...rule,
    color: textHex,
    backgroundColor: bgHex,
    paddingX: mmToPx((deco.paddingMm.left + deco.paddingMm.right) / 2),
    paddingY: mmToPx((deco.paddingMm.top + deco.paddingMm.bottom) / 2),
    marginTop: mmToPx(deco.marginMm.top),
    marginBottom: mmToPx(deco.marginMm.bottom),
    borderStyle: toLegacyBorderStyle(deco.border.style, deco.border.enabled),
    borderWidth: deco.border.enabled ? deco.border.widthDots : 0,
    borderColor: greyToHex(deco.border.grey),
    borderSides: deco.border.sides ? { ...deco.border.sides } : { ...DEFAULT_BORDER_SIDES },
    borderRadius: deco.border.cornerStyle === 'square' ? 0 : deco.border.radiusDots,
    accentPosition: accentPos,
    accentWidth: accentPos !== 'none' ? activeAccent.widthDots : 0,
    accentColor: accentPos !== 'none' ? greyToHex(activeAccent.grey) : '#000000',
    decoration: deco,
  };
}

/** Reset only the decoration block on one rule while preserving typography. */
export function resetRuleDecoration(rule: ElementStyleRule): ElementStyleRule {
  const clean = createDefaultElementDecoration();
  return syncLegacyFromDecoration(rule, clean);
}

/** Reset decorations across every sub-element in a MarkdownStyleConfig. */
export function resetAllDecorations(config: MarkdownStyleConfig): MarkdownStyleConfig {
  const next = cloneStyleConfig(config);
  for (const key of Object.keys(next.elements) as Array<Exclude<StyleTargetKey, 'container'>>) {
    next.elements[key] = resetRuleDecoration(next.elements[key]);
  }
  return next;
}

function rule(overrides: Partial<ElementStyleRule>): ElementStyleRule {
  return {
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 15,
    fontWeight: 400,
    lineHeight: 1.65,
    letterSpacing: 0,
    color: '#1f2328',
    textAlign: 'left',
    marginTop: 0,
    marginBottom: 12,
    paddingX: 0,
    paddingY: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderStyle: 'none',
    borderColor: '#d0d7de',
    borderRadius: 0,
    accentWidth: 0,
    accentPosition: 'none',
    accentColor: '#e85d2a',
    ...overrides,
  };
}

export const BUILTIN_PRESETS: MarkdownPreset[] = [
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Clean neutral spacing with crisp hierarchy.',
    config: {
      themeId: 'minimal',
      container: {
        maxWidth: 720,
        paddingX: 36,
        paddingY: 36,
        paragraphGap: 14,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#e5e7eb',
        borderRadius: 10,
        baseFontFamily: 'Plus Jakarta Sans',
      },
      elements: {
        h1: rule({ fontSize: 32, fontWeight: 700, lineHeight: 1.2, letterSpacing: -0.025, color: '#111827', marginTop: 0, marginBottom: 16 }),
        h2: rule({ fontSize: 22, fontWeight: 600, lineHeight: 1.3, letterSpacing: -0.015, color: '#111827', marginTop: 28, marginBottom: 10 }),
        h3: rule({ fontSize: 18, fontWeight: 600, lineHeight: 1.35, color: '#1f2937', marginTop: 22, marginBottom: 8 }),
        h4: rule({ fontSize: 15, fontWeight: 600, lineHeight: 1.4, color: '#374151', marginTop: 18, marginBottom: 6 }),
        h5: rule({ fontSize: 13, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0.02, color: '#4b5563', marginTop: 16, marginBottom: 6 }),
        h6: rule({ fontSize: 12, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0.04, color: '#6b7280', marginTop: 14, marginBottom: 6 }),
        body: rule({ fontSize: 15, fontWeight: 400, lineHeight: 1.65, color: '#374151', marginBottom: 14 }),
        blockquote: rule({
          fontSize: 15,
          lineHeight: 1.6,
          color: '#4b5563',
          marginTop: 16,
          marginBottom: 16,
          paddingX: 16,
          paddingY: 10,
          backgroundColor: '#f8fafc',
          borderRadius: 4,
          accentWidth: 3,
          accentPosition: 'left',
          accentColor: '#94a3b8',
        }),
        code: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 13,
          lineHeight: 1.55,
          color: '#111827',
          marginTop: 14,
          marginBottom: 14,
          paddingX: 14,
          paddingY: 12,
          backgroundColor: '#f3f4f6',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#e5e7eb',
          borderRadius: 6,
        }),
        list: rule({ fontSize: 15, lineHeight: 1.65, color: '#374151', marginTop: 6, marginBottom: 14, paddingX: 20 }),
        table: rule({ fontSize: 13.5, lineHeight: 1.5, color: '#1f2937', marginTop: 14, marginBottom: 16, paddingX: 10, paddingY: 8, borderWidth: 1, borderStyle: 'solid', borderColor: '#e5e7eb', borderRadius: 6, backgroundColor: '#ffffff' }),
        hr: rule({ marginTop: 24, marginBottom: 24, borderWidth: 1, borderStyle: 'solid', borderColor: '#e5e7eb' }),
        link: rule({ fontWeight: 500, color: '#e85d2a', marginBottom: 0 }),
      },
    },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Warm serif headings with magazine-grade rhythm.',
    config: {
      themeId: 'editorial',
      container: {
        maxWidth: 680,
        paddingX: 44,
        paddingY: 44,
        paragraphGap: 18,
        backgroundColor: '#fbfaf6',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#e5dfd3',
        borderRadius: 4,
        baseFontFamily: 'Georgia',
      },
      elements: {
        h1: rule({
          fontFamily: 'Georgia',
          fontSize: 38,
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: -0.02,
          color: '#1c1917',
          marginBottom: 18,
          paddingY: 10,
          accentWidth: 2,
          accentPosition: 'bottom',
          accentColor: '#1c1917',
        }),
        h2: rule({ fontFamily: 'Georgia', fontSize: 25, fontWeight: 600, lineHeight: 1.25, color: '#292524', marginTop: 32, marginBottom: 12 }),
        h3: rule({ fontFamily: 'Georgia', fontSize: 19, fontWeight: 600, lineHeight: 1.35, color: '#44403c', marginTop: 24, marginBottom: 8 }),
        h4: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 14, fontWeight: 700, letterSpacing: 0.05, color: '#57534e', marginTop: 20, marginBottom: 6 }),
        h5: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 13, fontWeight: 600, color: '#57534e', marginTop: 16, marginBottom: 6 }),
        h6: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 12, fontWeight: 600, color: '#78716c', marginTop: 14, marginBottom: 6 }),
        body: rule({ fontFamily: 'Georgia', fontSize: 16.5, lineHeight: 1.78, color: '#292524', marginBottom: 18 }),
        blockquote: rule({
          fontFamily: 'Georgia',
          fontSize: 18,
          lineHeight: 1.6,
          color: '#44403c',
          marginTop: 22,
          marginBottom: 22,
          paddingX: 20,
          paddingY: 12,
          backgroundColor: 'transparent',
          accentWidth: 3,
          accentPosition: 'left',
          accentColor: '#b45309',
        }),
        code: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 12.5,
          lineHeight: 1.6,
          color: '#1c1917',
          marginTop: 16,
          marginBottom: 16,
          paddingX: 16,
          paddingY: 14,
          backgroundColor: '#f3efe6',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#ddd6c6',
          borderRadius: 4,
        }),
        list: rule({ fontFamily: 'Georgia', fontSize: 16, lineHeight: 1.7, color: '#292524', marginTop: 8, marginBottom: 16, paddingX: 24 }),
        table: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 13.5, lineHeight: 1.5, color: '#292524', marginTop: 18, marginBottom: 20, paddingX: 12, paddingY: 9, borderWidth: 1, borderStyle: 'solid', borderColor: '#d6d0c4', backgroundColor: '#ffffff' }),
        hr: rule({ marginTop: 28, marginBottom: 28, borderWidth: 1, borderStyle: 'solid', borderColor: '#d6d0c4' }),
        link: rule({ fontFamily: 'Georgia', color: '#b45309', marginBottom: 0 }),
      },
    },
  },
  {
    id: 'technical',
    name: 'Technical',
    description: 'High-density dark specification sheet with monospace accents.',
    config: {
      themeId: 'technical',
      container: {
        maxWidth: 780,
        paddingX: 32,
        paddingY: 32,
        paragraphGap: 12,
        backgroundColor: '#14161a',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#2d313b',
        borderRadius: 8,
        baseFontFamily: 'Plus Jakarta Sans',
      },
      elements: {
        h1: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 28,
          fontWeight: 600,
          lineHeight: 1.25,
          letterSpacing: -0.02,
          color: '#f3f4f6',
          marginBottom: 16,
          paddingX: 12,
          paddingY: 4,
          accentWidth: 4,
          accentPosition: 'left',
          accentColor: '#e85d2a',
        }),
        h2: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 19,
          fontWeight: 600,
          lineHeight: 1.3,
          color: '#eceef2',
          marginTop: 26,
          marginBottom: 10,
          paddingY: 6,
          accentWidth: 1,
          accentPosition: 'bottom',
          accentColor: '#323642',
        }),
        h3: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 600, color: '#d5d9e2', marginTop: 20, marginBottom: 8 }),
        h4: rule({ fontFamily: 'IBM Plex Mono', fontSize: 13, fontWeight: 600, color: '#9ca3af', marginTop: 16, marginBottom: 6 }),
        h5: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12, fontWeight: 600, color: '#9ca3af', marginTop: 14, marginBottom: 4 }),
        h6: rule({ fontFamily: 'IBM Plex Mono', fontSize: 11, fontWeight: 600, color: '#6b7280', marginTop: 12, marginBottom: 4 }),
        body: rule({ fontSize: 14.5, lineHeight: 1.62, color: '#c5cbd6', marginBottom: 12 }),
        blockquote: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 13,
          lineHeight: 1.55,
          color: '#f0c7a8',
          marginTop: 14,
          marginBottom: 14,
          paddingX: 14,
          paddingY: 10,
          backgroundColor: '#1f1b19',
          borderRadius: 4,
          accentWidth: 3,
          accentPosition: 'left',
          accentColor: '#e85d2a',
        }),
        code: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 12.5,
          lineHeight: 1.55,
          color: '#e5e7eb',
          marginTop: 12,
          marginBottom: 14,
          paddingX: 14,
          paddingY: 12,
          backgroundColor: '#0c0d10',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#292c34',
          borderRadius: 6,
        }),
        list: rule({ fontSize: 14.5, lineHeight: 1.62, color: '#c5cbd6', marginTop: 4, marginBottom: 12, paddingX: 20 }),
        table: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12.5, lineHeight: 1.45, color: '#d5d9e2', marginTop: 14, marginBottom: 16, paddingX: 10, paddingY: 8, borderWidth: 1, borderStyle: 'solid', borderColor: '#2f333d', borderRadius: 4, backgroundColor: '#191b21' }),
        hr: rule({ marginTop: 22, marginBottom: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: '#3a3e49' }),
        link: rule({ fontFamily: 'IBM Plex Mono', color: '#f28258', marginBottom: 0 }),
      },
    },
  },
  {
    id: 'thermal',
    name: 'Thermal 1-bit',
    description: 'High-contrast pure black & white tuned for label stock.',
    config: {
      themeId: 'thermal',
      container: {
        maxWidth: 460,
        paddingX: 20,
        paddingY: 20,
        paragraphGap: 10,
        backgroundColor: '#fcfcfa',
        borderWidth: 2,
        borderStyle: 'solid',
        borderColor: '#111111',
        borderRadius: 0,
        baseFontFamily: 'IBM Plex Mono',
      },
      elements: {
        h1: rule({
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 24,
          fontWeight: 800,
          lineHeight: 1.15,
          letterSpacing: 0.01,
          color: '#fcfcfa',
          backgroundColor: '#111111',
          textAlign: 'center',
          paddingX: 10,
          paddingY: 8,
          marginBottom: 12,
        }),
        h2: rule({
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 17,
          fontWeight: 700,
          color: '#111111',
          marginTop: 16,
          marginBottom: 8,
          paddingY: 4,
          accentWidth: 2,
          accentPosition: 'bottom',
          accentColor: '#111111',
        }),
        h3: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 14, fontWeight: 700, color: '#111111', marginTop: 12, marginBottom: 6 }),
        h4: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12, fontWeight: 700, color: '#111111', marginTop: 10, marginBottom: 4 }),
        h5: rule({ fontFamily: 'IBM Plex Mono', fontSize: 11, fontWeight: 700, color: '#111111', marginTop: 8, marginBottom: 4 }),
        h6: rule({ fontFamily: 'IBM Plex Mono', fontSize: 11, fontWeight: 600, color: '#111111', marginTop: 8, marginBottom: 4 }),
        body: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12, lineHeight: 1.45, color: '#111111', marginBottom: 10 }),
        blockquote: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 11.5,
          lineHeight: 1.4,
          color: '#111111',
          marginTop: 10,
          marginBottom: 10,
          paddingX: 10,
          paddingY: 6,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: '#111111',
          accentWidth: 4,
          accentPosition: 'left',
          accentColor: '#111111',
        }),
        code: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 11,
          lineHeight: 1.35,
          color: '#111111',
          marginTop: 10,
          marginBottom: 10,
          paddingX: 8,
          paddingY: 8,
          backgroundColor: '#ffffff',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#111111',
        }),
        list: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12, lineHeight: 1.45, color: '#111111', marginTop: 4, marginBottom: 10, paddingX: 18 }),
        table: rule({ fontFamily: 'IBM Plex Mono', fontSize: 11, lineHeight: 1.35, color: '#111111', marginTop: 10, marginBottom: 10, paddingX: 6, paddingY: 5, borderWidth: 1, borderStyle: 'solid', borderColor: '#111111', backgroundColor: '#ffffff' }),
        hr: rule({ marginTop: 14, marginBottom: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: '#111111' }),
        link: rule({ fontFamily: 'IBM Plex Mono', fontWeight: 700, color: '#111111', marginBottom: 0 }),
      },
    },
  },
  {
    id: 'solid-frame',
    name: 'Solid Frame',
    description: 'Pure 1-bit crisp black frame built for thermal stock.',
    config: {
      themeId: 'solid-frame',
      container: {
        maxWidth: 460,
        paddingX: 20,
        paddingY: 18,
        marginX: 6,
        marginY: 6,
        paragraphGap: 10,
        textAlign: 'left',
        backgroundColor: '#ffffff',
        borderWidth: 3,
        borderStyle: 'solid',
        borderColor: '#000000',
        borderSides: { top: true, right: true, bottom: true, left: true },
        borderRadius: 0,
        baseFontFamily: 'Plus Jakarta Sans',
        dynamic: { ...DEFAULT_DYNAMIC_LAYOUT },
      },
      elements: {
        h1: rule({
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 22,
          fontWeight: 800,
          lineHeight: 1.15,
          color: '#000000',
          marginBottom: 8,
          paddingY: 4,
          accentWidth: 2,
          accentPosition: 'bottom',
          accentColor: '#000000',
        }),
        h2: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, color: '#000000', marginTop: 12, marginBottom: 6 }),
        h3: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 14, fontWeight: 700, color: '#000000', marginTop: 10, marginBottom: 4 }),
        h4: rule({ fontFamily: 'IBM Plex Mono', fontSize: 12, fontWeight: 700, color: '#000000', marginTop: 8, marginBottom: 4 }),
        h5: rule({ fontFamily: 'IBM Plex Mono', fontSize: 11, fontWeight: 700, color: '#000000', marginTop: 6, marginBottom: 3 }),
        h6: rule({ fontFamily: 'IBM Plex Mono', fontSize: 10.5, fontWeight: 600, color: '#000000', marginTop: 6, marginBottom: 3 }),
        body: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 12.5, lineHeight: 1.45, color: '#000000', marginBottom: 8 }),
        blockquote: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 11.5,
          lineHeight: 1.4,
          color: '#000000',
          marginTop: 8,
          marginBottom: 8,
          paddingX: 10,
          paddingY: 6,
          accentWidth: 3,
          accentPosition: 'left',
          accentColor: '#000000',
        }),
        code: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 11,
          lineHeight: 1.35,
          color: '#000000',
          marginTop: 8,
          marginBottom: 8,
          paddingX: 8,
          paddingY: 6,
          backgroundColor: '#ffffff',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#000000',
        }),
        list: rule({ fontFamily: 'Plus Jakarta Sans', fontSize: 12, lineHeight: 1.45, color: '#000000', marginTop: 4, marginBottom: 8, paddingX: 18 }),
        table: rule({
          fontFamily: 'IBM Plex Mono',
          fontSize: 11,
          lineHeight: 1.35,
          color: '#000000',
          marginTop: 8,
          marginBottom: 8,
          paddingX: 6,
          paddingY: 5,
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#000000',
          backgroundColor: '#ffffff',
        }),
        hr: rule({ marginTop: 10, marginBottom: 10, borderWidth: 2, borderStyle: 'solid', borderColor: '#000000' }),
        link: rule({ fontFamily: 'IBM Plex Mono', fontWeight: 700, color: '#000000', marginBottom: 0 }),
      },
    },
  },
];

export const TARGET_LABELS: Array<{ key: StyleTargetKey; label: string }> = [
  { key: 'container', label: 'Page' },
  { key: 'h1', label: 'H1' },
  { key: 'h2', label: 'H2' },
  { key: 'h3', label: 'H3' },
  { key: 'h4', label: 'H4' },
  { key: 'h5', label: 'H5' },
  { key: 'h6', label: 'H6' },
  { key: 'body', label: 'Body' },
  { key: 'blockquote', label: 'Quote' },
  { key: 'code', label: 'Code' },
  { key: 'list', label: 'List' },
  { key: 'table', label: 'Table' },
  { key: 'hr', label: 'Rule' },
  { key: 'link', label: 'Link' },
];

export const MD_FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'Georgia',
  'IBM Plex Mono',
  'Helvetica',
  'Courier New',
  'Arial Black',
];

export function normalizeStyleConfig(cfg: MarkdownStyleConfig): MarkdownStyleConfig {
  const c = cfg.container;
  const normalizedContainer = {
    ...c,
    marginX: typeof c.marginX === 'number' ? c.marginX : 0,
    marginY: typeof c.marginY === 'number' ? c.marginY : 0,
    textAlign: c.textAlign || 'left',
    borderSides: resolveBorderSides(c.borderSides),
    dynamic: c.dynamic ? { ...c.dynamic } : { ...DEFAULT_DYNAMIC_LAYOUT },
  };
  const nextElements = { ...cfg.elements } as MarkdownStyleConfig['elements'];
  for (const key of Object.keys(nextElements) as Array<Exclude<StyleTargetKey, 'container'>>) {
    const r = nextElements[key];
    nextElements[key] = {
      ...r,
      borderSides: resolveBorderSides(r.borderSides),
      decoration: resolveElementDecoration(r, key, normalizedContainer.backgroundColor),
    };
  }
  return {
    ...cfg,
    container: normalizedContainer,
    elements: nextElements,
  };
}

export function cloneStyleConfig(cfg: MarkdownStyleConfig): MarkdownStyleConfig {
  return normalizeStyleConfig(JSON.parse(JSON.stringify(cfg)) as MarkdownStyleConfig);
}

export function ruleToInlineStyle(r: Partial<ElementStyleRule>): React.CSSProperties {
  const s: React.CSSProperties = {};
  if (r.fontFamily !== undefined) s.fontFamily = `"${r.fontFamily}", system-ui, sans-serif`;
  if (r.fontSize !== undefined) s.fontSize = `${r.fontSize}px`;
  if (r.fontWeight !== undefined) s.fontWeight = r.fontWeight;
  if (r.lineHeight !== undefined) s.lineHeight = r.lineHeight;
  if (r.letterSpacing !== undefined) s.letterSpacing = `${r.letterSpacing}em`;
  if (r.color !== undefined) s.color = r.color;
  if (r.textAlign !== undefined) s.textAlign = r.textAlign;
  if (r.marginTop !== undefined) s.marginTop = `${r.marginTop}px`;
  if (r.marginBottom !== undefined) s.marginBottom = `${r.marginBottom}px`;
  if (r.paddingX !== undefined) {
    s.paddingLeft = `${r.paddingX}px`;
    s.paddingRight = `${r.paddingX}px`;
  }
  if (r.paddingY !== undefined) {
    s.paddingTop = `${r.paddingY}px`;
    s.paddingBottom = `${r.paddingY}px`;
  }
  if (r.backgroundColor !== undefined) s.backgroundColor = r.backgroundColor;
  if (r.borderRadius !== undefined) s.borderRadius = `${r.borderRadius}px`;
  if (r.borderWidth !== undefined && r.borderStyle && r.borderStyle !== 'none' && r.borderWidth > 0) {
    const sides = resolveBorderSides(r.borderSides);
    const cssWidth = r.borderStyle === 'double' ? Math.max(3, r.borderWidth) : r.borderWidth;
    const val = `${cssWidth}px ${r.borderStyle} ${r.borderColor || '#000000'}`;
    if (sides.top && sides.right && sides.bottom && sides.left) {
      s.border = val;
    } else {
      s.borderTop = sides.top ? val : 'none';
      s.borderRight = sides.right ? val : 'none';
      s.borderBottom = sides.bottom ? val : 'none';
      s.borderLeft = sides.left ? val : 'none';
    }
  } else if (r.borderStyle === 'none' || r.borderWidth === 0) {
    s.border = 'none';
  }
  if (r.accentPosition === 'left' && r.accentWidth && r.accentWidth > 0) {
    s.borderLeft = `${r.accentWidth}px solid ${r.accentColor || '#e85d2a'}`;
  } else if (r.accentPosition === 'bottom' && r.accentWidth && r.accentWidth > 0) {
    s.borderBottom = `${r.accentWidth}px solid ${r.accentColor || '#e85d2a'}`;
  }
  return s;
}

/**
 * Generates CSS custom properties for instant, zero-reparse live updates on the preview container.
 */
export function buildMarkdownCssVars(config: MarkdownStyleConfig): React.CSSProperties {
  const c = config.container;
  const cssWidth = c.borderStyle === 'double' ? Math.max(3, c.borderWidth) : c.borderWidth;
  const sides = resolveBorderSides(c.borderSides);
  const borderVal =
    c.borderStyle !== 'none' && c.borderWidth > 0
      ? `${cssWidth}px ${c.borderStyle} ${c.borderColor}`
      : 'none';
  const vars: Record<string, string> = {
    '--md-max-w': `${c.maxWidth}px`,
    '--md-pad-x': `${c.paddingX}px`,
    '--md-pad-y': `${c.paddingY}px`,
    '--md-margin-x': `${c.marginX ?? 0}px`,
    '--md-margin-y': `${c.marginY ?? 0}px`,
    '--md-gap': `${c.paragraphGap}px`,
    '--md-bg': c.backgroundColor,
    '--md-border': borderVal,
    '--md-border-top': sides.top ? borderVal : 'none',
    '--md-border-right': sides.right ? borderVal : 'none',
    '--md-border-bottom': sides.bottom ? borderVal : 'none',
    '--md-border-left': sides.left ? borderVal : 'none',
    '--md-radius': `${c.borderRadius}px`,
    '--md-base-font': `"${c.baseFontFamily}", system-ui, sans-serif`,
    '--md-text-align': c.textAlign || 'left',
  };

  for (const [key, r] of Object.entries(config.elements)) {
    vars[`--md-${key}-color`] = r.color;
    vars[`--md-${key}-size`] = `${r.fontSize}px`;
    vars[`--md-${key}-weight`] = String(r.fontWeight);
    vars[`--md-${key}-bg`] = r.backgroundColor;
  }

  return vars as React.CSSProperties;
}

export const MD_STORAGE_KEYS = {
  source: 'fichero_md_source_v1',
  style: 'fichero_md_style_v1',
  overrides: 'fichero_md_overrides_v1',
  customPresets: 'fichero_md_custom_presets_v1',
};

export function loadCustomPresets(): MarkdownPreset[] {
  try {
    const raw = localStorage.getItem(MD_STORAGE_KEYS.customPresets);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: MarkdownPreset[]): void {
  try {
    localStorage.setItem(MD_STORAGE_KEYS.customPresets, JSON.stringify(presets));
  } catch {
    // ignore storage quota
  }
}
