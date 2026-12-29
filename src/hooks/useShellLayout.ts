import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_LABEL_HEIGHT_MM,
  MAX_ZOOM,
  MIN_ZOOM,
} from '../constants/studioConfig';
import {
  type ImageToolTab,
  type InspectorTab,
  type LabelScene,
  MAX_WIDTH_MM,
  SCREEN_PX_PER_MM,
  type TopPanelTab,
} from '../types/studio';
import {
  clamp,
  getClipboardElementCount,
  STORAGE_KEYS,
} from '../utils/storage';

export type LeftRailTab = 'add' | 'catalogue' | 'snippets' | null;

export interface UseShellLayoutParams {
  sceneRef: React.MutableRefObject<LabelScene | null>;
  selectedIdRef: React.MutableRefObject<string | null>;
}

export function useShellLayout({ sceneRef, selectedIdRef }: UseShellLayoutParams) {
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.inspectorOpen);
      return saved === null ? false : saved === 'true';
    } catch {
      return false;
    }
  });
  const [inspectorPinned, setInspectorPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.inspectorPinned) === 'true';
    } catch {
      return false;
    }
  });
  const [clipboardCount, setClipboardCount] = useState<number>(() => getClipboardElementCount());
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false
  );
  const [leftRailTab, setLeftRailTab] = useState<LeftRailTab>(null);
  const [imageToolTab, setImageToolTab] = useState<ImageToolTab>('adjust');

  // Shared Inspector / Layers menu tab (desktop right panel & mobile bottom sheet)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.inspectorTab) === 'layers' ? 'layers' : 'inspector';
    } catch {
      return 'inspector';
    }
  });

  // Mobile Bottom Sheet (Inspector | Layers)
  const [bottomOpen, setBottomOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.bottomPanelOpen) === 'true';
    } catch {
      return false;
    }
  });
  const [bottomHeight, setBottomHeight] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(STORAGE_KEYS.bottomPanelHeight));
      return Number.isFinite(n) && n >= 150 && n <= 850 ? n : 300;
    } catch {
      return 300;
    }
  });
  const [bottomExpandedMobile, setBottomExpandedMobile] = useState(false);

  // Device Top Panel (History | Queue | Terminal) toggled by clicking device name
  const [topPanelOpen, setTopPanelOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.topPanelOpen) === 'true';
    } catch {
      return false;
    }
  });
  const [topPanelTab, setTopPanelTab] = useState<TopPanelTab>(() => {
    try {
      const v = localStorage.getItem(STORAGE_KEYS.topPanelTab);
      return v === 'monitor' || v === 'history' || v === 'queue' || v === 'terminal' || v === 'settings'
        ? v
        : 'monitor';
    } catch {
      return 'monitor';
    }
  });
  const [topPanelHeight, setTopPanelHeight] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(STORAGE_KEYS.topPanelHeight));
      return Number.isFinite(n) && n >= 130 && n <= 560 ? n : 220;
    } catch {
      return 220;
    }
  });
  const [topPanelExpandedMobile, setTopPanelExpandedMobile] = useState(false);

  const [zoom, setZoom] = useState<number>(1.2);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 40, y: 40 });
  const [fitLock, setFitLock] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.fitLock) === 'true';
    } catch {
      return false;
    }
  });
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [lockDrag, setLockDrag] = useState<boolean>(false);
  const [cropMode, setCropMode] = useState<boolean>(false);
  const [cutoutMode, setCutoutMode] = useState<boolean>(false);
  const [eraserMode, setEraserMode] = useState<boolean>(false);
  const [eraserSizePx, setEraserSizePx] = useState<number>(16);
  const [eraserRestore, setEraserRestore] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.fitLock, String(fitLock));
    } catch {
      // ignore
    }
  }, [fitLock]);

  const fitZoomToStage = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const el = stageRef.current;
    const vw = el?.clientWidth || window.innerWidth;
    const vh = el?.clientHeight || window.innerHeight - 160;
    const padX = vw < 640 ? 48 : 96;
    const padY = vh < 380 ? 52 : 96;
    const availW = Math.max(80, vw - padX);
    const availH = Math.max(80, vh - padY);
    const labelW = scene.nup.enabled
      ? Math.min(MAX_WIDTH_MM, scene.nup.cols * scene.nup.tileW + Math.max(0, scene.nup.cols - 1) * scene.nup.gutterMm)
      : scene.label.w;
    const labelH = scene.nup.enabled
      ? Math.min(MAX_LABEL_HEIGHT_MM, scene.nup.rows * scene.nup.tileH + Math.max(0, scene.nup.rows - 1) * scene.nup.gutterMm)
      : scene.label.h;
    const sheetW = Math.max(1, labelW * SCREEN_PX_PER_MM);
    const sheetH = Math.max(1, labelH * SCREEN_PX_PER_MM);
    const best = Math.round(clamp(Math.min(availW / sheetW, availH / sheetH), MIN_ZOOM, MAX_ZOOM) * 100) / 100;
    setZoom(best);
    setPan({
      x: Math.round((vw - sheetW * best) / 2),
      y: Math.round((vh - sheetH * best) / 2),
    });
  }, [sceneRef]);

  const fitToView = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const selectedId = selectedIdRef.current;
    const target = scene.elements.find((e) => e.id === selectedId) || null;
    if (!target || scene.nup.enabled) {
      fitZoomToStage();
      return;
    }
    const el = stageRef.current;
    const vw = el?.clientWidth || window.innerWidth;
    const vh = el?.clientHeight || window.innerHeight - 160;
    const padX = vw < 640 ? 56 : 120;
    const padY = vh < 380 ? 72 : 140;
    const availW = Math.max(60, vw - padX);
    const availH = Math.max(60, vh - padY);
    const elW = Math.max(1, target.w * SCREEN_PX_PER_MM);
    const elH = Math.max(
      1,
      (target.type === 'text' || target.type === 'counter' ? (target.size || 6) * 1.2 : target.h ?? 8) * SCREEN_PX_PER_MM
    );
    const best = Math.round(clamp(Math.min(availW / elW, availH / elH), MIN_ZOOM, MAX_ZOOM) * 100) / 100;
    setZoom(best);
    setPan({
      x: Math.round(vw / 2 - (target.x + target.w / 2) * SCREEN_PX_PER_MM * best),
      y: Math.round(vh / 2 - (target.y + elH / SCREEN_PX_PER_MM / 2) * SCREEN_PX_PER_MM * best),
    });
  }, [sceneRef, selectedIdRef, fitZoomToStage]);

  const handleZoomPanChange = useCallback((nextZ: number, nextPan: { x: number; y: number }) => {
    setZoom(nextZ);
    setPan(nextPan);
  }, []);

  const zoomUtilityTo = useCallback(
    (nextZoom: number) => {
      const el = stageRef.current;
      const vw = el?.clientWidth || window.innerWidth;
      const vh = el?.clientHeight || window.innerHeight - 160;
      const cx = vw / 2;
      const cy = vh / 2;
      const clampedZ = Math.round(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM) * 1000) / 1000;
      setPan((prevPan) => {
        const sheetX = (cx - prevPan.x) / zoom;
        const sheetY = (cy - prevPan.y) / zoom;
        return {
          x: cx - sheetX * clampedZ,
          y: cy - sheetY * clampedZ,
        };
      });
      setZoom(clampedZ);
    },
    [zoom]
  );

  // Track narrow viewport breakpoint + clipboard sync + auto-fit canvas once on mount
  useEffect(() => {
    const onResize = () => setIsNarrowViewport(window.innerWidth < 900);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.clipboard) setClipboardCount(getClipboardElementCount());
    };
    const onFocus = () => setClipboardCount(getClipboardElementCount());
    window.addEventListener('resize', onResize);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    const rafId = window.requestAnimationFrame(() => fitZoomToStage());
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist right inspector & unified bottom panel state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.inspectorOpen, String(inspectorOpen));
    } catch {
      // ignore
    }
  }, [inspectorOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.inspectorTab, inspectorTab);
    } catch {
      // ignore
    }
  }, [inspectorTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bottomPanelOpen, String(bottomOpen));
    } catch {
      // ignore
    }
  }, [bottomOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bottomPanelHeight, String(bottomHeight));
    } catch {
      // ignore
    }
  }, [bottomHeight]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.topPanelOpen, String(topPanelOpen));
    } catch {
      // ignore
    }
  }, [topPanelOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.topPanelTab, topPanelTab);
    } catch {
      // ignore
    }
  }, [topPanelTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.topPanelHeight, String(topPanelHeight));
    } catch {
      // ignore
    }
  }, [topPanelHeight]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.inspectorPinned, String(inspectorPinned));
    } catch {
      // ignore
    }
  }, [inspectorPinned]);

  // Device Top Panel toggle (History | Queue | Terminal)
  const handleToggleDevicePanel = useCallback(
    (target?: TopPanelTab) => {
      if (!target) {
        setTopPanelOpen((v) => {
          if (v) setTopPanelExpandedMobile(false);
          return !v;
        });
        return;
      }
      if (topPanelOpen && topPanelTab === target) {
        setTopPanelOpen(false);
        setTopPanelExpandedMobile(false);
      } else {
        setTopPanelOpen(true);
        setTopPanelTab(target);
      }
    },
    [topPanelOpen, topPanelTab]
  );

  return {
    inspectorOpen,
    setInspectorOpen,
    inspectorPinned,
    setInspectorPinned,
    clipboardCount,
    setClipboardCount,
    isNarrowViewport,
    leftRailTab,
    setLeftRailTab,
    imageToolTab,
    setImageToolTab,
    inspectorTab,
    setInspectorTab,
    bottomOpen,
    setBottomOpen,
    bottomHeight,
    setBottomHeight,
    bottomExpandedMobile,
    setBottomExpandedMobile,
    topPanelOpen,
    setTopPanelOpen,
    topPanelTab,
    setTopPanelTab,
    topPanelHeight,
    setTopPanelHeight,
    topPanelExpandedMobile,
    setTopPanelExpandedMobile,
    zoom,
    pan,
    fitLock,
    setFitLock,
    showGrid,
    setShowGrid,
    lockDrag,
    setLockDrag,
    cropMode,
    setCropMode,
    cutoutMode,
    setCutoutMode,
    eraserMode,
    setEraserMode,
    eraserSizePx,
    setEraserSizePx,
    eraserRestore,
    setEraserRestore,
    stageRef,
    toastMsg,
    showToast,
    fitZoomToStage,
    fitToView,
    handleZoomPanChange,
    zoomUtilityTo,
    handleToggleDevicePanel,
  };
}
