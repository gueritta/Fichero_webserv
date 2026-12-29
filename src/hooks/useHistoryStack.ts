import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HistoryNode,
  LabelScene,
  MissingAssetFlag,
  SceneElement,
} from '../types/studio';
import {
  ensureElementIds,
  loadPersistedScene,
  persistScene,
  uid,
} from '../utils/storage';
import { loadServerScene, saveServerScene } from '../utils/assetClient';
import {
  buildDensityPacketHex,
  buildSpeedPacketHex,
  type StudioLogLevel,
  type StudioLogSource,
} from '../utils/studioLog';

export interface UseHistoryStackParams {
  showToast: (msg: string) => void;
  appendLog: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  onHydrateAssets: () => Promise<void>;
  onMissingAssets: (flags: MissingAssetFlag[]) => void;
  onClearSelection: () => void;
}

export function useHistoryStack({
  showToast,
  appendLog,
  onHydrateAssets,
  onMissingAssets,
  onClearSelection,
}: UseHistoryStackParams) {
  const [scene, setScene] = useState<LabelScene>(() => loadPersistedScene());
  const [historyNodes, setHistoryNodes] = useState<HistoryNode[]>([]);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const serverSaveTimerRef = useRef<number | null>(null);
  const serverHydratedRef = useRef(false);

  // Hydrate scene & stored fonts/assets from Express server once on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ scene: srvScene, missingAssets: missing }] = await Promise.all([
          loadServerScene(),
          onHydrateAssets(),
        ]);
        if (!active) return;
        if (srvScene && srvScene.label?.w && Array.isArray(srvScene.elements)) {
          setScene(ensureElementIds(srvScene));
        }
        if (missing?.length) onMissingAssets(missing);
      } catch {
        // stay on localStorage scene
      } finally {
        serverHydratedRef.current = true;
      }
    })();
    return () => {
      active = false;
    };
  }, [onHydrateAssets, onMissingAssets]);

  // Persist scene to localStorage + debounced server JSON sync
  useEffect(() => {
    persistScene(scene);
    if (!serverHydratedRef.current) return;
    if (serverSaveTimerRef.current) window.clearTimeout(serverSaveTimerRef.current);
    serverSaveTimerRef.current = window.setTimeout(() => {
      saveServerScene(scene)
        .then((res) => {
          if (Array.isArray(res.missingAssets)) onMissingAssets(res.missingAssets);
        })
        .catch(() => {
          // ignore transient sync error
        });
    }, 450);
    return () => {
      if (serverSaveTimerRef.current) window.clearTimeout(serverSaveTimerRef.current);
    };
  }, [scene, onMissingAssets]);

  // Seed initial history snapshot once
  useEffect(() => {
    if (historyNodes.length === 0) {
      const id = uid('h');
      const node: HistoryNode = {
        id,
        parentId: null,
        label: 'Initial label',
        timestamp: Date.now(),
        elementsJson: JSON.stringify(scene.elements),
        labelW: scene.label.w,
        labelH: scene.label.h,
        thumbUrl: null,
      };
      setHistoryNodes([node]);
      setActiveHistoryId(id);
      undoStackRef.current = [id];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push branch-safe history snapshot (FR-5)
  const pushHistory = useCallback(
    (nextScene: LabelScene, label: string, thumbUrl: string | null = null) => {
      const id = uid('h');
      const node: HistoryNode = {
        id,
        parentId: activeHistoryId,
        label,
        timestamp: Date.now(),
        elementsJson: JSON.stringify(nextScene.elements),
        labelW: nextScene.label.w,
        labelH: nextScene.label.h,
        thumbUrl,
      };
      setHistoryNodes((prev) => {
        const next = [...prev, node];
        return next.length > 60 ? next.slice(next.length - 60) : next;
      });
      setActiveHistoryId(id);
      undoStackRef.current.push(id);
      if (undoStackRef.current.length > 60) undoStackRef.current.shift();
      redoStackRef.current = [];
    },
    [activeHistoryId]
  );

  // Restore history node (FR-5)
  const restoreHistoryNode = useCallback(
    (node: HistoryNode) => {
      try {
        const parsedElements = JSON.parse(node.elementsJson) as SceneElement[];
        setScene((prev) => ({
          ...prev,
          label: { w: node.labelW, h: node.labelH },
          elements: parsedElements,
        }));
        setActiveHistoryId(node.id);
        onClearSelection();
        showToast(`Restored: ${node.label}`);
      } catch {
        showToast('Could not restore snapshot');
      }
    },
    [onClearSelection, showToast]
  );

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length <= 1) return;
    const currentId = undoStackRef.current.pop()!;
    redoStackRef.current.push(currentId);
    const prevId = undoStackRef.current[undoStackRef.current.length - 1];
    const node = historyNodes.find((n) => n.id === prevId);
    if (node) restoreHistoryNode(node);
  }, [historyNodes, restoreHistoryNode]);

  const handleRedo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const nextId = redoStackRef.current.pop()!;
    undoStackRef.current.push(nextId);
    const node = historyNodes.find((n) => n.id === nextId);
    if (node) restoreHistoryNode(node);
  }, [historyNodes, restoreHistoryNode]);

  const handleUpdateScene = useCallback(
    (patch: Partial<LabelScene>, historyLabel?: string) => {
      setScene((prev) => {
        let nextElements = patch.elements ?? prev.elements;
        if (patch.label && patch.label.w !== prev.label.w) {
          const newW = patch.label.w;
          let changed = false;
          const synced = nextElements.map((el) => {
            if (el.type === 'ruler' && el.matchMediaWidth && (el.w !== newW || el.x !== 0)) {
              changed = true;
              return { ...el, x: 0, w: newW };
            }
            return el;
          });
          if (changed) nextElements = synced;
        }
        const next = { ...prev, ...patch, elements: nextElements };
        if (historyLabel) pushHistory(next, historyLabel);
        return next;
      });
      if (typeof patch.density === 'number' && historyLabel) {
        appendLog('packet', 'printer', `Set burn density ${patch.density}/10`, buildDensityPacketHex(patch.density));
      }
      if (typeof patch.speed === 'number' && historyLabel) {
        appendLog('packet', 'printer', `Set feed speed ${patch.speed}/5`, buildSpeedPacketHex(patch.speed));
      }
    },
    [pushHistory, appendLog]
  );

  return {
    scene,
    setScene,
    historyNodes,
    setHistoryNodes,
    activeHistoryId,
    canUndo: undoStackRef.current.length > 1,
    canRedo: redoStackRef.current.length > 0,
    pushHistory,
    restoreHistoryNode,
    handleUndo,
    handleRedo,
    handleUpdateScene,
  };
}
