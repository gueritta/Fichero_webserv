import type { SceneElement, TextElement } from '../types/studio';
import { DOTS_PER_MM } from '../types/studio';
import { createDefaultElementDecoration, type ElementDecoration } from '../markdown/types';
import { STYLE_CLIPBOARD_KEY } from '../constants/studioConfig';

/** Resolve a complete ElementDecoration from any SceneElement (migrating legacy fields smoothly). */
export function resolveElementBoxDecoration(el: SceneElement): ElementDecoration {
  if (el.decoration) {
    return createDefaultElementDecoration(el.decoration);
  }
  const hasBorder = (el.type === 'text' || el.type === 'counter') && Boolean(el.border);
  const bWidthMm = el.type === 'text' || el.type === 'counter' ? el.borderWidth ?? 0.25 : 0;
  const bRadMm = el.type === 'text' || el.type === 'counter' ? el.borderRadius ?? 0 : 0;
  const padMm = el.type === 'text' || el.type === 'counter' ? el.padding ?? 0 : 0;
  return createDefaultElementDecoration({
    invert: Boolean(el.invert),
    paddingMm: { top: padMm, right: padMm, bottom: padMm, left: padMm },
    marginMm: { top: 0, bottom: 0 },
    border: {
      enabled: hasBorder,
      widthDots: Math.max(1, Math.min(12, Math.round(bWidthMm * DOTS_PER_MM * 0.25) || 2)),
      style: 'solid',
      dash: [4, 2],
      grey: 100,
      offsetDots: 0,
      cap: 'flat',
      cornerStyle: bRadMm > 0 ? 'rounded' : 'square',
      radiusDots: Math.round(bRadMm * DOTS_PER_MM * 0.25),
      sides: { top: true, right: true, bottom: true, left: true },
    },
  });
}

/** Build the element patch for applying an ElementDecoration while keeping legacy text/counter fields in sync. */
export function buildDecorationPatch(
  el: SceneElement,
  nextDeco: ElementDecoration
): Partial<SceneElement> {
  const patch: Partial<SceneElement> = {
    decoration: nextDeco,
    invert: nextDeco.invert,
  };
  if (el.type === 'text' || el.type === 'counter') {
    const avgPad = (nextDeco.paddingMm.left + nextDeco.paddingMm.right) / 2;
    (patch as Partial<TextElement>).border = nextDeco.border.enabled;
    (patch as Partial<TextElement>).padding = Math.round(avgPad * 10) / 10;
  }
  return patch;
}

export function saveDecorationClipboard(deco: ElementDecoration): void {
  try {
    sessionStorage.setItem(STYLE_CLIPBOARD_KEY, JSON.stringify(deco));
  } catch {
    // ignore storage errors
  }
}

export function loadDecorationClipboard(): ElementDecoration | null {
  try {
    const raw = sessionStorage.getItem(STYLE_CLIPBOARD_KEY);
    return raw ? createDefaultElementDecoration(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
