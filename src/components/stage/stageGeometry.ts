import type { LabelScene, SceneElement } from '../../types/studio';
import { clamp, round1 } from '../../utils/storage';

/** Magnetic snap threshold in mm while dragging elements on the stage. */
export const SNAP_TOLERANCE_MM = 0.7;

/** Minimum normalized crop region side ratio in source-pixel space. */
export const CROP_MIN_RATIO = 0.08;

/** Maximum working resolution dimension (px) for the eraser mask canvas. */
export const ERASER_MAX_MASK_DIM = 1024;

/** Maximum N-up sheet preview dimensions in mm. */
export const NUP_MAX_WIDTH_MM = 50;
export const NUP_MAX_HEIGHT_MM = 200;

export interface LiveReadout {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  mode: 'move' | 'scale' | 'rotate';
  screenX: number;
  screenY: number;
  distLeft: number;
  distTop: number;
  distRight: number;
  distBottom: number;
  snapX: number | null;
  snapY: number | null;
  nearestGapLabel?: string;
}

export interface ContextMenuState {
  x: number;
  y: number;
  elementId: string;
}

export interface FloatingToolbarPos {
  left: number;
  top: number;
  popoverSide: 'bottom' | 'top';
  popoverAlign: 'left' | 'right' | 'center';
}

export function getElementHeightMm(el: SceneElement): number {
  if (el.type === 'text') {
    if (el.h && el.h > 0) return round1(el.h);
    const size = el.size || 4;
    const lh = el.lineHeight || 1.2;
    const pad = el.padding ?? (el.border || el.invert ? Math.max(0.6, size * 0.16) : 0);
    const innerW = Math.max(2, (el.w || 20) - pad * 2);
    const avgCharW = size * 0.56;
    const maxCharsPerLine = Math.max(1, Math.floor(innerW / Math.max(0.5, avgCharW)));
    const paragraphs = (el.text || '').split('\n');
    let totalLines = 0;
    for (const p of paragraphs) {
      if (el.wrap === false) {
        totalLines += 1;
      } else {
        totalLines += Math.max(1, Math.ceil(Math.max(1, p.length) / maxCharsPerLine));
      }
    }
    return round1(Math.max(size, totalLines * size * lh + pad * 2));
  }
  if (el.type === 'counter') {
    if (el.h && el.h > 0) return round1(el.h);
    const size = el.size || 4;
    const lh = el.lineHeight || 1.2;
    const pad = el.padding ?? (el.border || el.invert ? Math.max(0.6, size * 0.16) : 0);
    return round1(Math.max(size, size * lh + pad * 2));
  }
  if (el.type === 'shape' && el.kind === 'line') {
    return round1(Math.max(1.8, el.h || 0.5));
  }
  if (el.type === 'markdown') {
    return round1(Math.max(6, el.h || 20));
  }
  if (el.type === 'svg') {
    return round1(Math.max(4, el.h || 18));
  }
  if (el.type === 'ruler') {
    return round1(Math.max(4, el.h || 16));
  }
  return round1(Math.max(1, el.h ?? 8));
}

export function computeFloatingToolbarPos(
  selectedEl: SceneElement,
  pan: { x: number; y: number },
  zoom: number,
  pxPerMm: number,
  viewportSize: { w: number; h: number }
): FloatingToolbarPos {
  const elH = getElementHeightMm(selectedEl);
  const elLeftPx = pan.x + selectedEl.x * pxPerMm * zoom;
  const elRightPx = pan.x + (selectedEl.x + selectedEl.w) * pxPerMm * zoom;
  const elTopPx = pan.y + selectedEl.y * pxPerMm * zoom;
  const elBottomPx = pan.y + (selectedEl.y + elH) * pxPerMm * zoom;
  const elCenterX = (elLeftPx + elRightPx) / 2;

  const margin = 10;
  const toolbarH = 54;
  const estBarW = Math.min(264, Math.max(220, viewportSize.w - margin * 2));
  const preferAbove = elTopPx > toolbarH + margin + 8;
  const rawTop = preferAbove ? elTopPx - toolbarH - 10 : elBottomPx + 10;
  const top = clamp(rawTop, margin, Math.max(margin, viewportSize.h - toolbarH - margin));
  const centerX = clamp(
    elCenterX,
    margin + estBarW / 2,
    Math.max(margin + estBarW / 2, viewportSize.w - margin - estBarW / 2)
  );
  const spaceBelow = viewportSize.h - (top + toolbarH);
  const spaceAbove = top;
  const popoverSide: 'bottom' | 'top' = spaceBelow >= 240 || spaceBelow >= spaceAbove ? 'bottom' : 'top';
  const popoverAlign: 'left' | 'right' | 'center' =
    centerX > viewportSize.w * 0.62 ? 'right' : centerX < viewportSize.w * 0.38 ? 'left' : 'center';
  return { left: centerX, top, popoverSide, popoverAlign };
}

export function computeDisplayDimensionsMm(scene: LabelScene): { wMm: number; hMm: number } {
  if (!scene.nup.enabled) {
    return { wMm: scene.label.w, hMm: scene.label.h };
  }
  return {
    wMm: Math.min(
      NUP_MAX_WIDTH_MM,
      scene.nup.cols * scene.nup.tileW + Math.max(0, scene.nup.cols - 1) * scene.nup.gutterMm
    ),
    hMm: Math.min(
      NUP_MAX_HEIGHT_MM,
      scene.nup.rows * scene.nup.tileH + Math.max(0, scene.nup.rows - 1) * scene.nup.gutterMm
    ),
  };
}
