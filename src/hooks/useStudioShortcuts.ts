import { useEffect } from 'react';
import type { LabelScene, SceneElement, TopPanelTab } from '../types/studio';
import { clamp, round1 } from '../utils/storage';
import type { LeftRailTab } from './useShellLayout';

export interface UseStudioShortcutsParams {
  selectedId: string | null;
  scene: LabelScene;
  reviewOpen: boolean;
  setReviewOpen: React.Dispatch<React.SetStateAction<boolean>>;
  printerModalOpen: boolean;
  setPrinterModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  leftRailTab: LeftRailTab;
  setLeftRailTab: React.Dispatch<React.SetStateAction<LeftRailTab>>;
  cropMode: boolean;
  setCropMode: React.Dispatch<React.SetStateAction<boolean>>;
  cutoutMode: boolean;
  setCutoutMode: React.Dispatch<React.SetStateAction<boolean>>;
  eraserMode: boolean;
  setEraserMode: React.Dispatch<React.SetStateAction<boolean>>;
  topPanelOpen: boolean;
  setTopPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleToggleDevicePanel: (target?: TopPanelTab) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  handleCopyElement: (id: string) => Promise<void>;
  handlePasteElements: () => Promise<void>;
  handleDuplicateElement: (id: string) => void;
  handleDeleteElement: (id: string) => void;
  handleChangeElement: (
    id: string,
    patch: Partial<SceneElement>,
    commit?: boolean,
    historyLabel?: string
  ) => void;
}

export function useStudioShortcuts({
  selectedId,
  scene,
  reviewOpen,
  setReviewOpen,
  printerModalOpen,
  setPrinterModalOpen,
  leftRailTab,
  setLeftRailTab,
  cropMode,
  setCropMode,
  cutoutMode,
  setCutoutMode,
  eraserMode,
  setEraserMode,
  topPanelOpen,
  setTopPanelOpen,
  setInspectorOpen,
  handleToggleDevicePanel,
  handleUndo,
  handleRedo,
  handleCopyElement,
  handlePasteElements,
  handleDuplicateElement,
  handleDeleteElement,
  handleChangeElement,
}: UseStudioShortcutsParams) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const mod = e.metaKey || e.ctrlKey;

      if (mod && (e.key === '`' || e.code === 'Backquote')) {
        e.preventDefault();
        handleToggleDevicePanel('terminal');
        return;
      }

      if (mod && e.key === '\\') {
        e.preventDefault();
        setInspectorOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (reviewOpen) setReviewOpen(false);
        else if (printerModalOpen) setPrinterModalOpen(false);
        else if (leftRailTab) setLeftRailTab(null);
        else if (cropMode) setCropMode(false);
        else if (cutoutMode) setCutoutMode(false);
        else if (eraserMode) setEraserMode(false);
        else if (topPanelOpen) setTopPanelOpen(false);
        return;
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (typing) return;

      if (!mod && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setInspectorOpen((v) => !v);
        return;
      }

      if (mod && e.key.toLowerCase() === 'c' && selectedId) {
        e.preventDefault();
        void handleCopyElement(selectedId);
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void handlePasteElements();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault();
        handleDuplicateElement(selectedId);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        handleDeleteElement(selectedId);
        return;
      }

      const step = e.shiftKey ? 1 : 0.5;
      const nudgeMap: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = nudgeMap[e.key];
      if (delta && selectedId) {
        e.preventDefault();
        const el = scene.elements.find((x) => x.id === selectedId);
        if (!el) return;
        const minX = el.type === 'ruler' ? -el.w + 2 : 0;
        const minY = el.type === 'ruler' ? -(el.h ?? 8) + 2 : 0;
        handleChangeElement(
          selectedId,
          {
            x: round1(clamp(el.x + delta[0], minX, scene.label.w)),
            y: round1(clamp(el.y + delta[1], minY, scene.label.h)),
          },
          true,
          'Nudge'
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    selectedId,
    scene,
    reviewOpen,
    setReviewOpen,
    printerModalOpen,
    setPrinterModalOpen,
    leftRailTab,
    setLeftRailTab,
    cropMode,
    setCropMode,
    cutoutMode,
    setCutoutMode,
    eraserMode,
    setEraserMode,
    topPanelOpen,
    setTopPanelOpen,
    setInspectorOpen,
    handleToggleDevicePanel,
    handleUndo,
    handleRedo,
    handleCopyElement,
    handlePasteElements,
    handleDuplicateElement,
    handleDeleteElement,
    handleChangeElement,
  ]);
}
