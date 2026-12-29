import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas as FabricCanvas, FabricObject, Rect } from 'fabric';
import type { ImageElement, LabelScene, SceneElement } from '../types/studio';
import { clamp, round1 } from '../utils/storage';
import { DraftingRulers } from './DraftingRulers';
import {
  ELEMENT_LONG_PRESS_MS,
  FLOATING_TOOLBAR_AUTO_HIDE_MS,
  LONG_PRESS_TOLERANCE_PX,
  MIN_ZOOM,
  MAX_ZOOM,
} from '../constants/studioConfig';
import {
  SNAP_TOLERANCE_MM,
  computeDisplayDimensionsMm,
  computeFloatingToolbarPos,
  getElementHeightMm,
  type ContextMenuState,
  type LiveReadout,
} from './stage/stageGeometry';
import { StageLiveGuides } from './stage/StageLiveGuides';
import { CropOverlay } from './stage/CropOverlay';
import { CutoutOverlay } from './stage/CutoutOverlay';
import { EraserOverlay } from './stage/EraserOverlay';
import { SelectionFloatingToolbar } from './stage/SelectionFloatingToolbar';
import { StageContextMenu } from './stage/StageContextMenu';
export { MIN_ZOOM, MAX_ZOOM };

interface LabelStageProps {
  scene: LabelScene;
  zoom: number;
  pan: { x: number; y: number };
  pxPerMm: number;
  showGrid: boolean;
  lockDrag: boolean;
  selectedId: string | null;
  inkCanvas: HTMLCanvasElement | null;
  cropMode: boolean;
  cutoutMode: boolean;
  eraserMode: boolean;
  eraserSizePx: number;
  eraserRestore: boolean;
  onZoomPanChange: (zoom: number, pan: { x: number; y: number }) => void;
  onFitView: () => void;
  onSelect: (id: string | null) => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onDuplicateElement: (id: string, offsetMm?: { dx: number; dy: number }) => void;
  onDuplicateAtPosition: (id: string, x: number, y: number) => void;
  onDeleteElement: (id: string) => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onSaveSnippet: (id: string) => void;
  onCopyElement: (id: string) => void;
  onToggleCrop: (v: boolean) => void;
  onToggleCutout: (v: boolean) => void;
  onToggleEraser: (v: boolean) => void;
  onExitNup?: () => void;
  onOpenMobileInspector?: () => void;
  /** Opens element inspector on both desktop and mobile (triggered by Edit button or touch long-press). */
  onOpenInspector?: (id: string) => void;
  stageRef?: React.RefObject<HTMLDivElement | null>;
}


export const LabelStage: React.FC<LabelStageProps> = ({
  scene,
  zoom,
  pan,
  pxPerMm,
  showGrid,
  lockDrag,
  selectedId,
  inkCanvas,
  cropMode,
  cutoutMode,
  eraserMode,
  eraserSizePx,
  eraserRestore,
  onZoomPanChange,
  onFitView,
  onSelect,
  onChangeElement,
  onDuplicateElement,
  onDuplicateAtPosition,
  onDeleteElement,
  onReorderElement,
  onCenterElement,
  onSaveSnippet,
  onCopyElement,
  onToggleCrop,
  onToggleCutout,
  onToggleEraser,
  onExitNup,
  onOpenMobileInspector,
  onOpenInspector,
  stageRef,
}) => {
  const internalStageRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = stageRef || internalStageRef;
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<FabricCanvas | null>(null);
  const inkDisplayRef = useRef<HTMLCanvasElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const objMapRef = useRef<Map<string, FabricObject>>(new Map());
  const sceneRef = useRef<LabelScene>(scene);
  const pxRef = useRef<number>(pxPerMm);
  const zoomRef = useRef<number>(zoom);
  const panRef = useRef<{ x: number; y: number }>(pan);
  const interactiveDisabledRef = useRef<boolean>(cropMode || cutoutMode || eraserMode || scene.nup.enabled);
  const isPinchingRef = useRef<boolean>(false);
  const isTransformingRef = useRef<boolean>(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const bgPanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const altCloneRef = useRef<{ active: boolean; sourceId: string; origX: number; origY: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const autoHideTimerRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  const isUpdatingFromReactRef = useRef(false);

  const [liveReadout, setLiveReadout] = useState<LiveReadout | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [selectionMoreOpen, setSelectionMoreOpen] = useState(false);
  const [floatingBarVisible, setFloatingBarVisible] = useState(false);

  const clearAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const dismissFloatingBar = useCallback(() => {
    clearAutoHideTimer();
    setFloatingBarVisible(false);
    setSelectionMoreOpen(false);
  }, [clearAutoHideTimer]);

  selectedIdRef.current = selectedId;

  // Latest callbacks & gesture state refs so event handlers never go stale
  const cbRef = useRef({
    onSelect,
    onChangeElement,
    onDuplicateAtPosition,
    onZoomPanChange,
    onOpenInspector,
    onOpenMobileInspector,
  });
  cbRef.current = {
    onSelect,
    onChangeElement,
    onDuplicateAtPosition,
    onZoomPanChange,
    onOpenInspector,
    onOpenMobileInspector,
  };
  sceneRef.current = scene;
  pxRef.current = pxPerMm;
  zoomRef.current = zoom;
  panRef.current = pan;
  interactiveDisabledRef.current = cropMode || cutoutMode || eraserMode || scene.nup.enabled;

  const widthPx = Math.round(scene.label.w * pxPerMm);
  const heightPx = Math.round(scene.label.h * pxPerMm);

  const { wMm: displayWmm, hMm: displayHmm } = computeDisplayDimensionsMm(scene);
  const displayWPx = Math.round(displayWmm * pxPerMm);
  const displayHPx = Math.round(displayHmm * pxPerMm);

  // Paint authoritative 1-bit #ink layer at full native resolution from thermalEngine output
  useEffect(() => {
    const dest = inkDisplayRef.current;
    if (!dest) return;
    if (!inkCanvas) {
      dest.width = Math.max(1, displayWPx);
      dest.height = Math.max(1, displayHPx);
      const ctx = dest.getContext('2d')!;
      ctx.clearRect(0, 0, dest.width, dest.height);
      return;
    }
    const targetW = Math.max(1, inkCanvas.width);
    const targetH = Math.max(1, inkCanvas.height);
    if (dest.width !== targetW || dest.height !== targetH) {
      dest.width = targetW;
      dest.height = targetH;
    }
    const ctx = dest.getContext('2d')!;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(inkCanvas, 0, 0);
  }, [inkCanvas, displayWPx, displayHPx]);

  // Dismiss context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [contextMenu]);

  // zoomToPoint helper shared by pinch, wheel, and stacked + / - controls
  const applyZoomAtClientPoint = useCallback((nextZoom: number, clientX: number, clientY: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const prevZ = zoomRef.current;
    const clampedZ = Math.round(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM) * 1000) / 1000;
    const sheetX = (localX - panRef.current.x) / prevZ;
    const sheetY = (localY - panRef.current.y) / prevZ;
    const nextPan = {
      x: localX - sheetX * clampedZ,
      y: localY - sheetY * clampedZ,
    };
    zoomRef.current = clampedZ;
    panRef.current = nextPan;
    cbRef.current.onZoomPanChange(clampedZ, nextPan);
  }, [viewportRef]);

  const zoomAtViewportCenter = useCallback(
    (factor: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      applyZoomAtClientPoint(zoomRef.current * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [viewportRef, applyZoomAtClientPoint]
  );

  // Prevent browser hijack: passive:false wheel (Ctrl/Cmd+wheel zoom, regular wheel pan) & multi-touch guard
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.0028);
        applyZoomAtClientPoint(zoomRef.current * factor, e.clientX, e.clientY);
      } else {
        e.preventDefault();
        const nextPan = {
          x: panRef.current.x - e.deltaX,
          y: panRef.current.y - e.deltaY,
        };
        panRef.current = nextPan;
        cbRef.current.onZoomPanChange(zoomRef.current, nextPan);
      }
    };

    const handleTouchGuard = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    vp.addEventListener('wheel', handleWheel, { passive: false });
    vp.addEventListener('touchstart', handleTouchGuard, { passive: false });
    vp.addEventListener('touchmove', handleTouchGuard, { passive: false });
    return () => {
      vp.removeEventListener('wheel', handleWheel);
      vp.removeEventListener('touchstart', handleTouchGuard);
      vp.removeEventListener('touchmove', handleTouchGuard);
    };
  }, [viewportRef, applyZoomAtClientPoint]);

  // Two-finger pinch-to-zoom + pan & background single-pointer pan
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const map = activePointersRef.current;
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (map.size === 2) {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      bgPanRef.current = null;
      isPinchingRef.current = true;
      const fc = fabricRef.current;
      if (fc) {
        fc.selection = false;
        fc.skipTargetFind = true;
        fc.requestRenderAll();
      }
      return;
    }

    // Single-pointer drag on empty dark viewport area (or outside paper) pans; a tap unselects
    const target = e.target as HTMLElement;
    const isInsideInteractiveOverlay = Boolean(target.closest('[role="toolbar"], [role="menu"]'));
    const isOutsidePaper =
      !isInsideInteractiveOverlay &&
      (target === e.currentTarget ||
        target.dataset?.viewportBg === 'true' ||
        !paperRef.current?.contains(target));
    if (map.size === 1 && isOutsidePaper) {
      bgPanRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const map = activePointersRef.current;
    if (!map.has(e.pointerId)) return;

    const prevPt = map.get(e.pointerId)!;
    const nextPt = { x: e.clientX, y: e.clientY };

    if (map.size === 2) {
      e.preventDefault();
      const entries = Array.from(map.entries());
      const otherEntry = entries.find(([id]) => id !== e.pointerId);
      if (!otherEntry) return;
      const otherPt = otherEntry[1];

      const prevDist = Math.hypot(prevPt.x - otherPt.x, prevPt.y - otherPt.y);
      const currDist = Math.hypot(nextPt.x - otherPt.x, nextPt.y - otherPt.y);
      const prevMidX = (prevPt.x + otherPt.x) / 2;
      const prevMidY = (prevPt.y + otherPt.y) / 2;
      const currMidX = (nextPt.x + otherPt.x) / 2;
      const currMidY = (nextPt.y + otherPt.y) / 2;

      map.set(e.pointerId, nextPt);

      const vp = viewportRef.current;
      if (!vp || prevDist < 8) return;
      const rect = vp.getBoundingClientRect();
      const prevZ = zoomRef.current;
      const ratio = currDist / prevDist;
      const nextZ = Math.round(clamp(prevZ * ratio, MIN_ZOOM, MAX_ZOOM) * 1000) / 1000;

      const prevLocalX = prevMidX - rect.left;
      const prevLocalY = prevMidY - rect.top;
      const currLocalX = currMidX - rect.left;
      const currLocalY = currMidY - rect.top;

      // Keep pinch midpoint locked in sheet space while applying midpoint delta pan
      const sheetX = (prevLocalX - panRef.current.x) / prevZ;
      const sheetY = (prevLocalY - panRef.current.y) / prevZ;
      const nextPan = {
        x: currLocalX - sheetX * nextZ,
        y: currLocalY - sheetY * nextZ,
      };
      zoomRef.current = nextZ;
      panRef.current = nextPan;
      cbRef.current.onZoomPanChange(nextZ, nextPan);
      return;
    }

    map.set(e.pointerId, nextPt);

    if (bgPanRef.current && bgPanRef.current.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - bgPanRef.current.startX, e.clientY - bgPanRef.current.startY) > 6) {
        bgPanRef.current.moved = true;
      }
      const dx = e.clientX - bgPanRef.current.lastX;
      const dy = e.clientY - bgPanRef.current.lastY;
      bgPanRef.current.lastX = e.clientX;
      bgPanRef.current.lastY = e.clientY;
      const nextPan = { x: panRef.current.x + dx, y: panRef.current.y + dy };
      panRef.current = nextPan;
      cbRef.current.onZoomPanChange(zoomRef.current, nextPan);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const map = activePointersRef.current;
    map.delete(e.pointerId);
    if (bgPanRef.current?.pointerId === e.pointerId) {
      const wasTap = e.type === 'pointerup' && !bgPanRef.current.moved && !isPinchingRef.current;
      bgPanRef.current = null;
      if (wasTap) {
        dismissFloatingBar();
        cbRef.current.onSelect(null);
      }
    }
    if (isPinchingRef.current && map.size < 2) {
      isPinchingRef.current = false;
      const fc = fabricRef.current;
      if (fc) {
        fc.skipTargetFind = interactiveDisabledRef.current;
        fc.requestRenderAll();
      }
    }
  };

  // Initialize Fabric.js interactive canvas ONCE
  useEffect(() => {
    if (!canvasElRef.current) return;
    const fc = new FabricCanvas(canvasElRef.current, {
      width: widthPx,
      height: heightPx,
      backgroundColor: 'transparent',
      selection: false,
      preserveObjectStacking: true,
      stopContextMenu: true,
      fireRightClick: true,
    });
    fabricRef.current = fc;

    const computeSnapAndReadout = (
      target: FabricObject,
      el: SceneElement,
      mode: 'move' | 'scale' | 'rotate'
    ): LiveReadout => {
      const s = pxRef.current;
      const sc = sceneRef.current;
      const sx = target.scaleX || 1;
      const sy = target.scaleY || 1;
      const boxW = (target.width || 1) * sx;
      const boxH = (target.height || 1) * sy;
      const wMm = round1(Math.max(1, boxW / s));
      const hMm = round1(Math.max(0.5, boxH / s));
      // Target uses center origin to match thermalEngine.ts rotation pivot
      let xMm = round1(((target.left || 0) - boxW / 2) / s);
      let yMm = round1(((target.top || 0) - boxH / 2) / s);
      const angle = round1(((target.angle || 0) % 360 + 360) % 360);

      let snapX: number | null = null;
      let snapY: number | null = null;
      let nearestGapLabel: string | undefined;

      if (mode === 'move') {
        const tol = SNAP_TOLERANCE_MM; // mm snap tolerance
        const labelCX = sc.label.w / 2;
        const labelCY = sc.label.h / 2;
        const objCX = xMm + wMm / 2;
        const objCY = yMm + hMm / 2;

        if (Math.abs(objCX - labelCX) < tol) {
          xMm = round1(labelCX - wMm / 2);
          target.set('left', (xMm + wMm / 2) * s);
          snapX = labelCX;
        }
        if (Math.abs(objCY - labelCY) < tol) {
          yMm = round1(labelCY - hMm / 2);
          target.set('top', (yMm + hMm / 2) * s);
          snapY = labelCY;
        }

        // Check alignment with neighbor elements
        let bestDist = Infinity;
        for (const other of sc.elements) {
          if (other.id === el.id) continue;
          const oh = getElementHeightMm(other);
          const otherCX = other.x + other.w / 2;
          const otherCY = other.y + oh / 2;
          if (snapX === null && Math.abs(xMm - other.x) < tol) {
            xMm = other.x;
            target.set('left', (xMm + wMm / 2) * s);
            snapX = other.x;
          } else if (snapX === null && Math.abs(objCX - otherCX) < tol) {
            xMm = round1(otherCX - wMm / 2);
            target.set('left', (xMm + wMm / 2) * s);
            snapX = otherCX;
          }
          if (snapY === null && Math.abs(yMm - other.y) < tol) {
            yMm = other.y;
            target.set('top', (yMm + hMm / 2) * s);
            snapY = other.y;
          } else if (snapY === null && Math.abs(objCY - otherCY) < tol) {
            yMm = round1(otherCY - hMm / 2);
            target.set('top', (yMm + hMm / 2) * s);
            snapY = otherCY;
          }
          const vGap = yMm >= other.y + oh ? yMm - (other.y + oh) : other.y >= yMm + hMm ? other.y - (yMm + hMm) : -1;
          if (vGap >= 0 && vGap < bestDist) {
            bestDist = vGap;
            nearestGapLabel = `${round1(vGap)} mm gap`;
          }
        }
      }

      const distLeft = round1(xMm);
      const distTop = round1(yMm);
      const distRight = round1(sc.label.w - (xMm + wMm));
      const distBottom = round1(sc.label.h - (yMm + hMm));

      return {
        x: xMm,
        y: yMm,
        w: wMm,
        h: hMm,
        angle,
        mode,
        screenX: target.left || 0,
        screenY: Math.max(0, (target.top || 0) - boxH / 2),
        distLeft,
        distTop,
        distRight,
        distBottom,
        snapX,
        snapY,
        nearestGapLabel,
      };
    };

    const getElByObj = (obj?: FabricObject | null): SceneElement | null => {
      if (!obj) return null;
      const id = (obj as FabricObject & { __elId?: string }).__elId;
      if (!id) return null;
      return sceneRef.current.elements.find((e) => e.id === id) || null;
    };

    fc.on('selection:created', (e) => {
      if (isUpdatingFromReactRef.current || isPinchingRef.current) return;
      const el = getElByObj(e.selected?.[0]);
      cbRef.current.onSelect(el ? el.id : null);
    });
    fc.on('selection:updated', (e) => {
      if (isUpdatingFromReactRef.current || isPinchingRef.current) return;
      const el = getElByObj(e.selected?.[0]);
      cbRef.current.onSelect(el ? el.id : null);
    });
    fc.on('selection:cleared', () => {
      if (isUpdatingFromReactRef.current || isPinchingRef.current) return;
      cbRef.current.onSelect(null);
      setLiveReadout(null);
    });

    fc.on('mouse:down', (opt) => {
      if (isPinchingRef.current) return;
      const e = opt.e as MouseEvent;
      const el = getElByObj(opt.target);

      // Right-click opens context menu (FR-10) and hides floating bar so menus never collide
      if (e.button === 2 && el) {
        dismissFloatingBar();
        cbRef.current.onSelect(el.id);
        setContextMenu({ x: e.clientX, y: e.clientY, elementId: el.id });
        return;
      }

      // Clicking an already-selected element again dismisses the floating selection toolbar
      if (el && el.id === selectedIdRef.current) {
        dismissFloatingBar();
      }

      // FR-8 Alt/Option + drag prepares duplicate-on-drop
      if (e.altKey && el) {
        altCloneRef.current = { active: true, sourceId: el.id, origX: el.x, origY: el.y };
      } else {
        altCloneRef.current = null;
      }

      // Touch-compatible long-press opens the element inspector (with jitter tolerance)
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressStartRef.current = null;
      const rawEv = opt.e as Event;
      const isTouch =
        (rawEv as PointerEvent).pointerType === 'touch' ||
        (typeof TouchEvent !== 'undefined' && rawEv instanceof TouchEvent) ||
        'touches' in rawEv;
      if (el && isTouch) {
        const cx = (rawEv as TouchEvent).touches?.[0]?.clientX ?? e.clientX;
        const cy = (rawEv as TouchEvent).touches?.[0]?.clientY ?? e.clientY;
        longPressStartRef.current = { x: cx, y: cy };
        longPressTimerRef.current = window.setTimeout(() => {
          if (isPinchingRef.current || isTransformingRef.current) return;
          try {
            navigator.vibrate?.(18);
          } catch {
            // ignore
          }
          cbRef.current.onSelect(el.id);
          if (cbRef.current.onOpenInspector) {
            cbRef.current.onOpenInspector(el.id);
          } else if (cbRef.current.onOpenMobileInspector) {
            cbRef.current.onOpenMobileInspector();
          }
          longPressTimerRef.current = null;
          longPressStartRef.current = null;
        }, ELEMENT_LONG_PRESS_MS);
      }

      if (!opt.target) {
        dismissFloatingBar();
        cbRef.current.onSelect(null);
      }
    });

    fc.on('mouse:move', (opt) => {
      if (longPressTimerRef.current && longPressStartRef.current) {
        const rawEv = opt.e as Event;
        const mx = (rawEv as TouchEvent).touches?.[0]?.clientX ?? (rawEv as MouseEvent).clientX;
        const my = (rawEv as TouchEvent).touches?.[0]?.clientY ?? (rawEv as MouseEvent).clientY;
        if (
          Math.hypot(mx - longPressStartRef.current.x, my - longPressStartRef.current.y) >
          LONG_PRESS_TOLERANCE_PX
        ) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
          longPressStartRef.current = null;
        }
      }
      const el = getElByObj(opt.target);
      setHoverId(el ? el.id : null);
    });

    fc.on('mouse:up', () => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      isTransformingRef.current = false;
      altCloneRef.current = null;
      setLiveReadout(null);
    });

    fc.on('object:moving', (opt) => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      isTransformingRef.current = true;
      const obj = opt.target;
      const el = getElByObj(obj);
      if (!obj || !el) return;
      const readout = computeSnapAndReadout(obj, el, 'move');
      setLiveReadout(readout);
      if (!altCloneRef.current?.active) {
        cbRef.current.onChangeElement(el.id, { x: readout.x, y: readout.y }, false);
      }
    });

    fc.on('object:scaling', (opt) => {
      isTransformingRef.current = true;
      const obj = opt.target;
      const el = getElByObj(obj);
      if (!obj || !el) return;
      const readout = computeSnapAndReadout(obj, el, 'scale');
      setLiveReadout(readout);
    });

    fc.on('object:rotating', (opt) => {
      isTransformingRef.current = true;
      const obj = opt.target;
      const el = getElByObj(obj);
      if (!obj || !el) return;
      const readout = computeSnapAndReadout(obj, el, 'rotate');
      setLiveReadout(readout);
    });

    fc.on('object:modified', (opt) => {
      isTransformingRef.current = false;
      const obj = opt.target;
      const el = getElByObj(obj);
      if (!obj || !el) return;
      const s = pxRef.current;
      const sx = obj.scaleX || 1;
      const sy = obj.scaleY || 1;
      const boxW = (obj.width || 1) * sx;
      const boxH = (obj.height || 1) * sy;
      const sc = sceneRef.current;
      const isRuler = el.type === 'ruler';
      const nx = isRuler
        ? round1(clamp(((obj.left || 0) - boxW / 2) / s, -2000, sc.label.w - 1))
        : round1(clamp(((obj.left || 0) - boxW / 2) / s, 0, sc.label.w - 1));
      const ny = round1(clamp(((obj.top || 0) - boxH / 2) / s, 0, sc.label.h - 1));
      const nw = isRuler
        ? round1(clamp(boxW / s, 5, 2000))
        : round1(clamp(boxW / s, 2, sc.label.w));
      const nh = round1(clamp(boxH / s, 0.5, sc.label.h));
      const angle = round1((((obj.angle || 0) % 360) + 360) % 360);

      // Handle Alt+drag clone drop (FR-8)
      if (altCloneRef.current?.active && altCloneRef.current.sourceId === el.id) {
        altCloneRef.current = null;
        const origH = getElementHeightMm(el) * s;
        obj.set({ scaleX: 1, scaleY: 1, left: (el.x + el.w / 2) * s, top: el.y * s + origH / 2 });
        obj.setCoords();
        cbRef.current.onDuplicateAtPosition(el.id, nx, ny);
        setLiveReadout(null);
        return;
      }

      if (el.type === 'text' || el.type === 'counter') {
        const nextSize = round1(clamp((el.size || 6) * Math.sqrt(sx * sy), 1.5, 22));
        cbRef.current.onChangeElement(
          el.id,
          { x: nx, y: ny, w: nw, size: nextSize, angle },
          true,
          `Transform ${el.type}`
        );
      } else if (el.type === 'shape' && el.kind === 'line') {
        cbRef.current.onChangeElement(
          el.id,
          { x: nx, y: ny, w: nw, angle },
          true,
          'Move line'
        );
      } else if (el.type === 'ruler') {
        const stayedDynamic =
          el.matchMediaWidth && Math.abs(nw - sc.label.w) < 0.2 && Math.abs(nx) < 0.2;
        cbRef.current.onChangeElement(
          el.id,
          { x: nx, y: ny, w: nw, h: nh, angle, matchMediaWidth: stayedDynamic },
          true,
          'Transform ruler'
        );
      } else {
        cbRef.current.onChangeElement(
          el.id,
          { x: nx, y: ny, w: nw, h: nh, angle },
          true,
          `Transform ${el.type}`
        );
      }
      obj.set({ scaleX: 1, scaleY: 1 });
      setLiveReadout(null);
    });

    return () => {
      fc.dispose();
      fabricRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalculate Fabric offset whenever viewport zoom/pan, canvas size, or container layout changes
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    fc.calcOffset();
  }, [zoom, pan.x, pan.y, widthPx, heightPx]);

  useEffect(() => {
    const vp = viewportRef.current;
    const fc = fabricRef.current;
    if (!vp || !fc) return;
    const ro = new ResizeObserver(() => {
      fc.calcOffset();
    });
    ro.observe(vp);
    const refreshOffset = () => {
      fc.calcOffset();
    };
    fc.on('mouse:down:before', refreshOffset);
    window.addEventListener('resize', refreshOffset);
    return () => {
      ro.disconnect();
      fc.off('mouse:down:before', refreshOffset);
      window.removeEventListener('resize', refreshOffset);
    };
  }, []);

  // Sync Fabric canvas dimensions & objects whenever scene, zoom, lockDrag, or selectedId changes
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    isUpdatingFromReactRef.current = true;

    // Only call setDimensions when actual canvas size changes so active drags/clicks are never reset
    if (fc.getWidth() !== widthPx || fc.getHeight() !== heightPx) {
      fc.setDimensions({ width: widthPx, height: heightPx });
    }
    fc.calcOffset();

    // Remove stale objects
    const activeIds = new Set(scene.elements.map((e) => e.id));
    for (const [id, obj] of objMapRef.current.entries()) {
      if (!activeIds.has(id)) {
        fc.remove(obj);
        objMapRef.current.delete(id);
      }
    }

    // Add or update transparent hit-proxies matching scene elements in exact mm coordinates (center-origin)
    const interactiveDisabled = cropMode || cutoutMode || eraserMode || scene.nup.enabled;
    fc.skipTargetFind = interactiveDisabled || isPinchingRef.current;

    // Toggle pointer-events on Fabric's wrapper so N-up preview never swallows dead clicks
    if (fc.wrapperEl) {
      fc.wrapperEl.style.pointerEvents = interactiveDisabled ? 'none' : 'auto';
      fc.wrapperEl.style.display = scene.nup.enabled ? 'none' : 'block';
    }

    const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const effCornerSize = Math.round(clamp((isTouch ? 15 : 9) / Math.max(0.2, zoom), 5, 22));
    const effBorderScale = clamp(1.5 / Math.max(0.2, zoom), 0.6, 3.5);

    scene.elements.forEach((el, idx) => {
      const hMm = getElementHeightMm(el);
      const x = el.x * pxPerMm;
      const y = el.y * pxPerMm;
      const w = Math.max(8, el.w * pxPerMm);
      const h = Math.max(8, hMm * pxPerMm);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const isHovered = hoverId === el.id && selectedId !== el.id;

      let obj = objMapRef.current.get(el.id) as (Rect & { __elId?: string }) | undefined;
      if (!obj) {
        obj = new Rect({
          left: cx,
          top: cy,
          width: w,
          height: h,
          originX: 'center',
          originY: 'center',
          angle: el.angle || 0,
          fill: 'rgba(0,0,0,0)',
          stroke: 'rgba(0,0,0,0)',
          strokeWidth: 0,
          borderColor: '#e85d2a',
          cornerColor: '#ffffff',
          cornerStrokeColor: '#e85d2a',
          cornerStyle: 'rect',
          cornerSize: effCornerSize,
          touchCornerSize: Math.round(clamp(28 / Math.max(0.2, zoom), 12, 42)),
          transparentCorners: false,
          padding: isTouch ? 3 : 1,
          borderScaleFactor: effBorderScale,
          objectCaching: false,
        }) as Rect & { __elId?: string };
        obj.__elId = el.id;
        fc.add(obj);
        objMapRef.current.set(el.id, obj);
      } else {
        obj.set({
          cornerSize: effCornerSize,
          touchCornerSize: Math.round(clamp(28 / Math.max(0.2, zoom), 12, 42)),
          borderScaleFactor: effBorderScale,
          stroke: isHovered ? 'rgba(232,93,42,0.55)' : 'rgba(0,0,0,0)',
          strokeWidth: isHovered ? Math.max(0.8, 1.2 / Math.max(0.2, zoom)) : 0,
          strokeDashArray: isHovered ? [4, 3] : undefined,
        });
        // Avoid overwriting geometry mid-drag/scale/rotate
        if (!(isTransformingRef.current && selectedId === el.id)) {
          obj.set({
            left: cx,
            top: cy,
            width: w,
            height: h,
            scaleX: 1,
            scaleY: 1,
            angle: el.angle || 0,
          });
        }
      }

      const locked = interactiveDisabled || Boolean(el.locked) || lockDrag;
      obj.set({
        visible: el.visible !== false,
        selectable: !interactiveDisabled && el.visible !== false,
        evented: !interactiveDisabled && el.visible !== false,
        lockMovementX: locked,
        lockMovementY: locked,
        lockScalingX: locked || (el.type === 'image' && (cropMode || cutoutMode || eraserMode)),
        lockScalingY: locked || (el.type === 'shape' && el.kind === 'line'),
        lockRotation: locked || (el.type === 'image' && (cropMode || cutoutMode || eraserMode)),
      });
      if (!(isTransformingRef.current && selectedId === el.id)) {
        obj.setCoords();
      }
      fc.moveObjectTo(obj, idx);
    });

    if (selectedId && objMapRef.current.has(selectedId) && !interactiveDisabled) {
      if (fc.getActiveObject() !== objMapRef.current.get(selectedId)) {
        fc.setActiveObject(objMapRef.current.get(selectedId)!);
      }
    } else if (!selectedId || interactiveDisabled) {
      if (fc.getActiveObject()) fc.discardActiveObject();
    }

    fc.requestRenderAll();
    isUpdatingFromReactRef.current = false;
  }, [scene, pxPerMm, widthPx, heightPx, zoom, selectedId, lockDrag, cropMode, cutoutMode, eraserMode, hoverId]);

  const selectedEl = scene.elements.find((e) => e.id === selectedId) || null;
  const selectedImg = selectedEl?.type === 'image' ? (selectedEl as ImageElement) : null;

  // Track viewport bounds so the fixed-scale floating toolbar always stays cleanly inside the screen
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const sync = () => setViewportSize({ w: vp.clientWidth || 800, h: vp.clientHeight || 600 });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [viewportRef]);

  // Show floating toolbar when a new element is selected; hide when cleared or overlay modes activate
  useEffect(() => {
    clearAutoHideTimer();
    setSelectionMoreOpen(false);
    if (!selectedId || cropMode || cutoutMode || eraserMode || scene.nup.enabled) {
      setFloatingBarVisible(false);
      return;
    }
    setFloatingBarVisible(true);
  }, [selectedId, cropMode, cutoutMode, eraserMode, scene.nup.enabled, clearAutoHideTimer]);

  // Dismiss floating toolbar immediately when dragging/scaling/rotating or opening right-click context menu
  useEffect(() => {
    if (liveReadout || contextMenu) {
      dismissFloatingBar();
    }
  }, [liveReadout, contextMenu, dismissFloatingBar]);

  // Auto-hide floating toolbar 1500ms after selection (paused while More popover is open)
  useEffect(() => {
    clearAutoHideTimer();
    if (!floatingBarVisible || selectionMoreOpen || liveReadout || contextMenu || !selectedId) {
      return;
    }
    autoHideTimerRef.current = window.setTimeout(() => {
      autoHideTimerRef.current = null;
      setFloatingBarVisible(false);
      setSelectionMoreOpen(false);
    }, FLOATING_TOOLBAR_AUTO_HIDE_MS);
    return clearAutoHideTimer;
  }, [floatingBarVisible, selectionMoreOpen, liveReadout, contextMenu, selectedId, clearAutoHideTimer]);

  // Dismiss floating toolbar when clicking outside the label canvas (outside paperRef; toolbar stops propagation)
  useEffect(() => {
    if (!floatingBarVisible) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && paperRef.current?.contains(target)) return;
      dismissFloatingBar();
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [floatingBarVisible, dismissFloatingBar]);

  // Clean up any pending auto-hide timeout on unmount
  useEffect(() => clearAutoHideTimer, [clearAutoHideTimer]);

  // Fixed 1:1 viewport-space position for floating selection toolbar (never follows view zoom scale!)
  const floatingToolbarPos =
    floatingBarVisible &&
    selectedEl &&
    !cropMode &&
    !cutoutMode &&
    !eraserMode &&
    !liveReadout &&
    !contextMenu &&
    !scene.nup.enabled
      ? computeFloatingToolbarPos(selectedEl, pan, zoom, pxPerMm, viewportSize)
      : null;

  const activeRulerRect = selectedEl
    ? { x: selectedEl.x, y: selectedEl.y, w: selectedEl.w, h: getElementHeightMm(selectedEl) }
    : null;

  return (
    <div
      ref={viewportRef}
      data-viewport-bg="true"
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      style={{ touchAction: 'none' }}
      className="relative flex-1 overflow-hidden touch-none select-none bg-[#111214]"
    >
      <div
        className="absolute top-0 left-0 will-change-transform"
        style={{
          width: Math.round(displayWmm * pxPerMm),
          height: Math.round(displayHmm * pxPerMm),
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
      >
        {/* Precision mm drafting rulers (FR-6) */}
        <DraftingRulers
          widthMm={displayWmm}
          heightMm={displayHmm}
          pxPerMm={pxPerMm}
          activeRect={scene.nup.enabled ? null : activeRulerRect}
        />

        {/* Tactile thermal paper sheet */}
        <div
          ref={paperRef}
          className="relative bg-[#fcfcfa] shadow-[0_22px_60px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,255,255,0.08)]"
          style={{
            width: Math.round(displayWmm * pxPerMm),
            height: Math.round(displayHmm * pxPerMm),
          }}
        >
          {/* Optional 5 mm drafting grid */}
          {showGrid && (
            <div
              className="absolute inset-0 pointer-events-none z-10 opacity-60"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(30,64,175,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,64,175,0.09) 1px, transparent 1px)',
                backgroundSize: `${5 * pxPerMm}px ${5 * pxPerMm}px`,
              }}
            />
          )}

          {/* Bleed margin guide */}
          {scene.bleed && (
            <div
              className="absolute pointer-events-none z-10 border border-dashed border-[#e85d2a]/60"
              style={{ inset: Math.round(1.5 * pxPerMm) }}
            />
          )}

          {/* Authoritative 1-bit thermal ink layer (FR-16 single render path) */}
          <canvas
            ref={inkDisplayRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-[12]"
            style={{
              width: '100%',
              height: '100%',
              imageRendering: zoom >= 2.2 ? 'pixelated' : 'auto',
            }}
          />

          {/* Fabric.js interactive layer (wrapped by Fabric inside .canvas-container at top:0 left:0) */}
          <canvas ref={canvasElRef} width={widthPx} height={heightPx} />

          {/* FR-6 Snap alignment guides and floating live mm readout tooltip */}
          <StageLiveGuides liveReadout={liveReadout} pxPerMm={pxPerMm} />

          {/* Floating toolbar moved outside zoomed canvas wrapper so it stays fixed at touch-friendly 1:1 scale */}

          {/* FR-18 Interactive on-canvas Crop Box overlay */}
          {cropMode && selectedImg && (
            <CropOverlay
              el={selectedImg}
              pxPerMm={pxPerMm}
              onApply={(crop) => {
                onChangeElement(selectedImg.id, { crop }, true, 'Crop image');
                onToggleCrop(false);
              }}
              onCancel={() => onToggleCrop(false)}
            />
          )}

          {/* Live interactive on-canvas simple-form / free-form Cutout overlay */}
          {cutoutMode && selectedImg && (
            <CutoutOverlay
              el={selectedImg}
              pxPerMm={pxPerMm}
              onChangeCutout={(cutout, commit, label) => {
                onChangeElement(selectedImg.id, { cutout }, commit, label || 'Edit cutout');
              }}
              onDone={() => onToggleCutout(false)}
            />
          )}

          {/* FR-22 Interactive on-canvas Eraser Brush overlay */}
          {eraserMode && selectedImg && (
            <EraserOverlay
              el={selectedImg}
              pxPerMm={pxPerMm}
              brushSize={eraserSizePx}
              restore={eraserRestore}
              onCommitMask={(mask) => {
                onChangeElement(selectedImg.id, { mask }, true, eraserRestore ? 'Restore image mask' : 'Erase image mask');
              }}
              onDone={() => onToggleEraser(false)}
            />
          )}

          {/* Notice overlay when N-up sheet preview is active */}
          {scene.nup.enabled && (
            <div className="absolute inset-0 z-30 flex items-end justify-center p-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 px-2.5 py-1 rounded bg-[#14161a]/92 border border-[#3a3e49] text-[10px] text-[#eceef2] font-mono shadow-lg">
                <span>N-up {scene.nup.cols}×{scene.nup.rows} sheet preview</span>
                {onExitNup && (
                  <button
                    type="button"
                    onClick={onExitNup}
                    className="px-1.5 py-0.5 rounded bg-[#e85d2a] hover:bg-[#f26c3b] text-white font-sans font-medium"
                  >
                    Exit N-up to edit
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Fixed-Scale Enhanced Floating Selection Toolbar (NEVER scales with view zoom; zero horizontal scroll) */}
      {floatingToolbarPos && selectedEl && (
        <SelectionFloatingToolbar
          selectedEl={selectedEl}
          position={floatingToolbarPos}
          moreOpen={selectionMoreOpen}
          onToggleMore={() => setSelectionMoreOpen((v) => !v)}
          onCloseMore={() => setSelectionMoreOpen(false)}
          onDismiss={dismissFloatingBar}
          onEdit={(id) => {
            if (onOpenInspector) onOpenInspector(id);
            else onOpenMobileInspector?.();
          }}
          onDuplicateElement={onDuplicateElement}
          onDeleteElement={onDeleteElement}
          onCenterElement={onCenterElement}
          onReorderElement={onReorderElement}
          onChangeElement={onChangeElement}
          onSaveSnippet={onSaveSnippet}
          onToggleCrop={onToggleCrop}
          onToggleCutout={onToggleCutout}
          onToggleEraser={onToggleEraser}
        />
      )}

      {/* FR-10 Right-click context menu */}
      {contextMenu && (
        <StageContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onOpenInspector={(id) => {
            if (onOpenInspector) onOpenInspector(id);
            else onOpenMobileInspector?.();
          }}
          onDuplicateElement={onDuplicateElement}
          onCopyElement={onCopyElement}
          onSaveSnippet={onSaveSnippet}
          onCenterElement={onCenterElement}
          onReorderElement={onReorderElement}
          onDeleteElement={onDeleteElement}
        />
      )}
    </div>
  );
};
