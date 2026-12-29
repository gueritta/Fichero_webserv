import { useCallback, useMemo, useState } from 'react';
import type {
  ImageElement,
  InspectorTab,
  LabelScene,
  MarkdownElement,
  RollTrackerState,
  RulerElement,
  SceneElement,
  SheetPreset,
  Snippet,
  SvgElement,
} from '../types/studio';
import { computeTrimmedHeightMm } from '../engine/thermalEngine';
import { computeRecommendedRulerHeightMm } from '../engine/thermal/rulerRenderer';
import {
  clamp,
  getClipboardElementCount,
  loadSheetPresets,
  loadSnippets,
  readClipboardElements,
  round1,
  saveSheetPresets,
  saveSnippets,
  uid,
  writeClipboardElements,
} from '../utils/storage';
import {
  applyRollPresetToTracker,
  formatLengthMm,
  loadRollTracker,
  saveRollTracker,
} from '../utils/rollTracker';
import type { StudioLogLevel, StudioLogSource } from '../utils/studioLog';
import { SAMPLE_SVG_MARKUP, sanitizeSvgMarkup } from '../utils/svgSanitizer';
import { BUILTIN_PRESETS, cloneStyleConfig } from '../markdown/themes';
import type { LeftRailTab } from './useShellLayout';

export type AddElementKind =
  | 'text'
  | 'counter'
  | 'barcode'
  | 'qr'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'markdown'
  | 'svg'
  | 'ruler';

export interface UseElementActionsParams {
  scene: LabelScene;
  setScene: React.Dispatch<React.SetStateAction<LabelScene>>;
  selectedId: string | null;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  pushHistory: (nextScene: LabelScene, label: string, thumbUrl?: string | null) => void;
  handleUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  appendLog: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  showToast: (msg: string) => void;
  inspectorPinned: boolean;
  inspectorTab: InspectorTab;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setInspectorTab: React.Dispatch<React.SetStateAction<InspectorTab>>;
  setBottomOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setBottomExpandedMobile: React.Dispatch<React.SetStateAction<boolean>>;
  setLeftRailTab: React.Dispatch<React.SetStateAction<LeftRailTab>>;
  setClipboardCount: React.Dispatch<React.SetStateAction<number>>;
}

export function useElementActions({
  scene,
  setScene,
  selectedId,
  setSelectedId,
  pushHistory,
  handleUpdateScene,
  appendLog,
  showToast,
  inspectorPinned,
  inspectorTab,
  setInspectorOpen,
  setInspectorTab,
  setBottomOpen,
  setBottomExpandedMobile,
  setLeftRailTab,
  setClipboardCount,
}: UseElementActionsParams) {
  const [sheetPresets, setSheetPresets] = useState<SheetPreset[]>(() => loadSheetPresets());
  const [rollTracker, setRollTracker] = useState<RollTrackerState>(() => loadRollTracker(loadSheetPresets()));
  const [snippets, setSnippets] = useState<Snippet[]>(() => loadSnippets());

  // Canvas-first selection rule: auto-open on select; on deselect, hide bottom panel and close unpinned inspector
  const handleSelectElement = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (id) {
        setInspectorOpen(true);
        if (typeof window !== 'undefined' && window.innerWidth < 900) {
          setBottomOpen(true);
          if (inspectorTab !== 'layers') setInspectorTab('inspector');
        }
      } else {
        setBottomOpen(false);
        setBottomExpandedMobile(false);
        if (!inspectorPinned && inspectorTab !== 'layers') {
          setInspectorOpen(false);
        }
      }
    },
    [
      setSelectedId,
      setInspectorOpen,
      setBottomOpen,
      setBottomExpandedMobile,
      setInspectorTab,
      inspectorPinned,
      inspectorTab,
    ]
  );

  const handleChangeElement = useCallback(
    (id: string, patch: Partial<SceneElement>, commit = false, historyLabel?: string) => {
      setScene((prev) => {
        const nextElements = prev.elements.map((el) =>
          el.id === id ? ({ ...el, ...patch } as SceneElement) : el
        );
        const next = { ...prev, elements: nextElements };
        if (commit) pushHistory(next, historyLabel || 'Edit element');
        return next;
      });
    },
    [setScene, pushHistory]
  );

  const handleAddElement = useCallback(
    (kind: AddElementKind) => {
      const id = uid(kind);
      let el: SceneElement;
      if (kind === 'text') {
        el = {
          id,
          type: 'text',
          x: 4,
          y: 4,
          w: Math.min(42, scene.label.w - 6),
          text: 'New Label Text',
          size: 4.5,
          font: 'Plus Jakarta Sans',
          align: 'center',
          bold: false,
          wrap: true,
        };
      } else if (kind === 'counter') {
        el = {
          id,
          type: 'counter',
          x: 4,
          y: 12,
          w: Math.min(42, scene.label.w - 6),
          template: 'NO. {n} · {date}',
          prefix: '',
          suffix: '',
          start: 1,
          step: 1,
          padWidth: 4,
          size: 2.8,
          font: 'IBM Plex Mono',
          align: 'center',
          bold: true,
          wrap: true,
        };
      } else if (kind === 'barcode') {
        el = {
          id,
          type: 'barcode',
          x: 6,
          y: 18,
          w: Math.min(36, scene.label.w - 8),
          h: 13,
          data: '123456789012',
          format: 'code128',
          showText: true,
        };
      } else if (kind === 'qr') {
        el = {
          id,
          type: 'barcode',
          x: 15,
          y: 10,
          w: 18,
          h: 18,
          data: 'https://fichero.local/6181',
          format: 'qr',
          showText: false,
        };
      } else if (kind === 'markdown') {
        el = {
          id,
          type: 'markdown',
          x: 2,
          y: 2,
          w: Math.min(46, scene.label.w - 4),
          h: Math.min(26, scene.label.h - 4),
          source: `# Label Title\n\n- Spec item **one**\n- Spec item \`02\`\n\n> Notes render at native head DPI.`,
          styles: cloneStyleConfig(BUILTIN_PRESETS[0].config),
        } as MarkdownElement;
      } else if (kind === 'svg') {
        const sanitized = sanitizeSvgMarkup(SAMPLE_SVG_MARKUP);
        el = {
          id,
          type: 'svg',
          x: round1((scene.label.w - 18) / 2),
          y: 4,
          w: 18,
          h: 18,
          markup: sanitized.markup,
          viewBox: sanitized.viewBox,
          preserveAspectRatio: true,
          colorMode: 'auto',
          threshold: 128,
          dither: 'inherit',
        } as SvgElement;
      } else if (kind === 'ruler') {
        const defaultUnits: RulerElement['units'] = ['cm', 'inch'];
        el = {
          id,
          type: 'ruler',
          x: 0,
          y: 2,
          w: scene.label.w,
          h: computeRecommendedRulerHeightMm(defaultUnits.length, true),
          units: defaultUnits,
          dpi: 203,
          showDpiLegend: true,
          showUnitLabels: true,
          showNumbers: true,
          showBaseline: true,
          startOffsetMm: 0,
          tickSide: 'both',
          strokeWidthMm: 0.25,
          matchMediaWidth: true,
        } as RulerElement;
      } else if (kind === 'line') {
        el = {
          id,
          type: 'shape',
          kind: 'line',
          x: 4,
          y: round1(scene.label.h / 2),
          w: Math.min(42, scene.label.w - 6),
          h: 0.5,
          stroke: 0.35,
        };
      } else if (kind === 'rect') {
        el = {
          id,
          type: 'shape',
          kind: 'rect',
          x: 6,
          y: 6,
          w: 24,
          h: 14,
          stroke: 0.35,
          fill: false,
          radius: 0,
        };
      } else {
        el = {
          id,
          type: 'shape',
          kind: 'ellipse',
          x: 12,
          y: 8,
          w: 20,
          h: 20,
          stroke: 0.35,
          fill: false,
        };
      }
      setScene((prev) => {
        const next = { ...prev, elements: [...prev.elements, el] };
        pushHistory(next, `Add ${kind}`);
        return next;
      });
      setSelectedId(id);
      setInspectorOpen(true);
      appendLog('info', 'scene', `Added ${kind} (${id})`);
    },
    [scene.label.w, scene.label.h, setScene, setSelectedId, setInspectorOpen, pushHistory, appendLog]
  );

  const handleDuplicateElement = useCallback(
    (id: string, offsetMm = { dx: 1.5, dy: 2 }) => {
      const src = scene.elements.find((e) => e.id === id);
      if (!src) return;
      const minX = src.type === 'ruler' ? -src.w + 2 : 0;
      const minY = src.type === 'ruler' ? -(src.h ?? 8) + 2 : 0;
      const clone: SceneElement = {
        ...JSON.parse(JSON.stringify(src)),
        id: uid(src.type),
        x: round1(clamp(src.x + offsetMm.dx, minX, scene.label.w - 2)),
        y: round1(clamp(src.y + offsetMm.dy, minY, scene.label.h - 2)),
      };
      setScene((prev) => {
        const next = { ...prev, elements: [...prev.elements, clone] };
        pushHistory(next, `Duplicate ${src.type}`);
        return next;
      });
      setSelectedId(clone.id);
    },
    [scene.elements, scene.label.w, scene.label.h, setScene, setSelectedId, pushHistory]
  );

  const handleDuplicateAtPosition = useCallback(
    (id: string, x: number, y: number) => {
      const src = scene.elements.find((e) => e.id === id);
      if (!src) return;
      const minX = src.type === 'ruler' ? -src.w + 2 : 0;
      const minY = src.type === 'ruler' ? -(src.h ?? 8) + 2 : 0;
      const clone: SceneElement = {
        ...JSON.parse(JSON.stringify(src)),
        id: uid(src.type),
        x: round1(clamp(x, minX, scene.label.w - 2)),
        y: round1(clamp(y, minY, scene.label.h - 2)),
      };
      setScene((prev) => {
        const next = { ...prev, elements: [...prev.elements, clone] };
        pushHistory(next, `Alt-drag clone ${src.type}`);
        return next;
      });
      setSelectedId(clone.id);
      showToast('Duplicated element');
    },
    [scene.elements, scene.label.w, scene.label.h, setScene, setSelectedId, pushHistory, showToast]
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      setScene((prev) => {
        const next = { ...prev, elements: prev.elements.filter((e) => e.id !== id) };
        pushHistory(next, 'Delete element');
        return next;
      });
      setSelectedId((prev) => (prev === id ? null : prev));
    },
    [setScene, setSelectedId, pushHistory]
  );

  const handleReorderElement = useCallback(
    (id: string, dir: 'front' | 'back') => {
      setScene((prev) => {
        const el = prev.elements.find((e) => e.id === id);
        if (!el) return prev;
        const rest = prev.elements.filter((e) => e.id !== id);
        const nextElements = dir === 'front' ? [...rest, el] : [el, ...rest];
        const next = { ...prev, elements: nextElements };
        pushHistory(next, dir === 'front' ? 'Bring front' : 'Send back');
        return next;
      });
    },
    [setScene, pushHistory]
  );

  const handleCenterElement = useCallback(
    (id: string, axis: 'h' | 'v') => {
      setScene((prev) => {
        const nextElements = prev.elements.map((el) => {
          if (el.id !== id) return el;
          if (axis === 'h') return { ...el, x: round1((prev.label.w - el.w) / 2) };
          const h = el.type === 'text' || el.type === 'counter' ? el.size * 1.2 : el.h ?? 8;
          return { ...el, y: round1((prev.label.h - h) / 2) };
        });
        const next = { ...prev, elements: nextElements };
        pushHistory(next, axis === 'h' ? 'Center horizontally' : 'Center vertically');
        return next;
      });
    },
    [setScene, pushHistory]
  );

  // FR-9 Save / insert / delete snippets
  const handleSaveSnippet = useCallback(
    (id: string) => {
      const el = scene.elements.find((e) => e.id === id);
      if (!el) return;
      const defaultName =
        el.type === 'text'
          ? el.text.slice(0, 22) || 'Text snippet'
          : el.type === 'counter'
          ? `Counter ${el.template.slice(0, 14)}`
          : el.type === 'barcode'
          ? `${el.format.toUpperCase()} ${el.data.slice(0, 12)}`
          : el.type === 'ruler'
          ? `Ruler (${el.units.join('·')})`
          : `${el.type} block`;
      const snip: Snippet = {
        id: uid('snip'),
        name: defaultName,
        createdAt: Date.now(),
        elements: [JSON.parse(JSON.stringify(el))],
      };
      setSnippets((prev) => {
        const next = [snip, ...prev];
        saveSnippets(next);
        return next;
      });
      setLeftRailTab('snippets');
      showToast(`Saved snippet "${defaultName}"`);
    },
    [scene.elements, setLeftRailTab, showToast]
  );

  const handleInsertSnippet = useCallback(
    (snippet: Snippet) => {
      const inserted = snippet.elements.map((el) => {
        const minX = el.type === 'ruler' ? -el.w + 2 : 0;
        const minY = el.type === 'ruler' ? -(el.h ?? 8) + 2 : 0;
        return {
          ...JSON.parse(JSON.stringify(el)),
          id: uid(el.type),
          x: round1(clamp(el.x + 1, minX, scene.label.w - 4)),
          y: round1(clamp(el.y + 1, minY, scene.label.h - 4)),
        };
      }) as SceneElement[];
      setScene((prev) => {
        const next = { ...prev, elements: [...prev.elements, ...inserted] };
        pushHistory(next, `Insert "${snippet.name}"`);
        return next;
      });
      if (inserted[0]) setSelectedId(inserted[0].id);
      showToast(`Inserted "${snippet.name}"`);
    },
    [scene.label.w, scene.label.h, setScene, setSelectedId, pushHistory, showToast]
  );

  const handleDeleteSnippet = useCallback((id: string) => {
    setSnippets((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSnippets(next);
      return next;
    });
  }, []);

  // FR-13 Cross-label clipboard copy / paste
  const handleCopyElement = useCallback(
    async (id: string) => {
      const el = scene.elements.find((e) => e.id === id);
      if (!el) return;
      await writeClipboardElements([el]);
      setClipboardCount(getClipboardElementCount());
      showToast('Copied to cross-label clipboard');
    },
    [scene.elements, setClipboardCount, showToast]
  );

  const handlePasteElements = useCallback(async () => {
    const pasted = await readClipboardElements();
    if (!pasted || pasted.length === 0) {
      showToast('Clipboard empty');
      return;
    }
    const clones = pasted.map((el) => {
      const minX = el.type === 'ruler' ? -el.w + 2 : 0;
      const minY = el.type === 'ruler' ? -(el.h ?? 8) + 2 : 0;
      return {
        ...JSON.parse(JSON.stringify(el)),
        id: uid(el.type),
        x: round1(clamp((el.x ?? 2) + 1, minX, scene.label.w - 2)),
        y: round1(clamp((el.y ?? 2) + 1, minY, scene.label.h - 2)),
      };
    }) as SceneElement[];
    setScene((prev) => {
      const next = { ...prev, elements: [...prev.elements, ...clones] };
      pushHistory(next, 'Paste elements');
      return next;
    });
    setSelectedId(clones[clones.length - 1].id);
    showToast(`Pasted ${clones.length} element(s)`);
  }, [scene.label.w, scene.label.h, setScene, setSelectedId, pushHistory, showToast]);

  // FR-22 Promote image caption to live editable text element
  const handlePromoteOverlayToText = useCallback(
    (imgEl: ImageElement) => {
      const ov = imgEl.image.textOverlay;
      if (!ov) return;
      const newTextId = uid('txt');
      const liveText: SceneElement = {
        id: newTextId,
        type: 'text',
        x: imgEl.x,
        y: round1(imgEl.y + (imgEl.h * ov.yPct) / 100 - ov.sizeMm / 2),
        w: imgEl.w,
        text: ov.text,
        size: ov.sizeMm,
        font: 'Plus Jakarta Sans',
        align: 'center',
        bold: true,
        invert: ov.bgBox && ov.color === 'white',
      };
      setScene((prev) => {
        const nextElements = prev.elements
          .map((el) =>
            el.id === imgEl.id
              ? ({ ...el, image: { ...imgEl.image, textOverlay: { ...ov, enabled: false } } } as ImageElement)
              : el
          )
          .concat(liveText);
        const next = { ...prev, elements: nextElements };
        pushHistory(next, 'Promote caption to text');
        return next;
      });
      setSelectedId(newTextId);
      showToast('Promoted caption to live text element');
    },
    [setScene, setSelectedId, pushHistory, showToast]
  );

  // Auto trim height to ink bounds
  const handleTrimHeight = useCallback(async () => {
    const h = await computeTrimmedHeightMm(scene);
    handleUpdateScene({ label: { ...scene.label, h } }, `Fit height ${h} mm`);
    showToast(`Trimmed label height to ${h} mm`);
  }, [scene, handleUpdateScene, showToast]);

  // Sheet Setup Presets (save / apply / delete)
  const handleApplySheetPreset = useCallback(
    (preset: SheetPreset) => {
      handleUpdateScene(
        {
          label: { w: preset.w, h: preset.h },
          density: preset.density,
          speed: preset.speed,
          dither: preset.dither,
          bleed: preset.bleed,
          borderless: Boolean(preset.borderless),
          nup: { ...preset.nup },
        },
        `Preset: ${preset.name}`
      );
      if (typeof preset.rollLengthM === 'number' && preset.rollLengthM > 0) {
        setRollTracker((prev) => {
          const next = applyRollPresetToTracker(prev, preset);
          saveRollTracker(next);
          return next;
        });
      }
      showToast(
        typeof preset.rollLengthM === 'number' && preset.rollLengthM > 0 && rollTracker.resetOnApply
          ? `Applied "${preset.name}" · roll length reset to ${preset.rollLengthM} m`
          : `Applied preset "${preset.name}"`
      );
    },
    [handleUpdateScene, rollTracker.resetOnApply, showToast]
  );

  const handleSelectRollPreset = useCallback(
    (preset: SheetPreset) => {
      setRollTracker((prev) => {
        const next = applyRollPresetToTracker(prev, preset);
        saveRollTracker(next);
        appendLog(
          'info',
          'scene',
          `Active roll: ${next.rollName}`,
          next.printedLengthMm === 0
            ? `Reset to ${formatLengthMm(next.totalLengthMm)}`
            : `${formatLengthMm(Math.max(0, next.totalLengthMm - next.printedLengthMm))} remaining`
        );
        showToast(
          prev.resetOnApply
            ? `Switched to "${preset.name}" (reset to ${preset.rollLengthM ?? (next.totalLengthMm / 1000).toFixed(2)} m)`
            : `Switched active roll to "${preset.name}"`
        );
        return next;
      });
    },
    [appendLog, showToast]
  );

  const handleToggleRollResetOnApply = useCallback((checked: boolean) => {
    setRollTracker((prev) => {
      const next = { ...prev, resetOnApply: checked };
      saveRollTracker(next);
      return next;
    });
  }, []);

  const handleManualResetRoll = useCallback(() => {
    setRollTracker((prev) => {
      const next: RollTrackerState = {
        ...prev,
        printedLengthMm: 0,
        lastResetAt: Date.now(),
      };
      saveRollTracker(next);
      appendLog('info', 'scene', `Roll length reset`, `${next.rollName} · ${formatLengthMm(next.totalLengthMm)} remaining`);
      showToast(`Roll length reset to ${formatLengthMm(next.totalLengthMm)}`);
      return next;
    });
  }, [appendLog, showToast]);

  const handleChangeRollTotalLengthM = useCallback((meters: number) => {
    const mm = Math.max(100, Math.round(meters * 1000));
    setRollTracker((prev) => {
      const next: RollTrackerState = { ...prev, totalLengthMm: mm };
      saveRollTracker(next);
      return next;
    });
  }, []);

  const handleConsumeRollLength = useCallback(
    (lengthMm: number) => {
      if (!Number.isFinite(lengthMm) || lengthMm <= 0) return;
      setRollTracker((prev) => {
        const printedLengthMm = Math.round((prev.printedLengthMm + lengthMm) * 10) / 10;
        const next: RollTrackerState = { ...prev, printedLengthMm };
        saveRollTracker(next);
        const rem = Math.max(0, next.totalLengthMm - next.printedLengthMm);
        appendLog(
          rem <= 0 ? 'warn' : 'info',
          'print',
          `Roll consumed +${formatLengthMm(lengthMm)}`,
          `Printed ${formatLengthMm(next.printedLengthMm)} · Remaining ${formatLengthMm(rem)}`
        );
        return next;
      });
    },
    [appendLog]
  );

  const handleAdjustRollLength = useCallback((deltaMm: number) => {
    if (!Number.isFinite(deltaMm) || deltaMm === 0) return;
    setRollTracker((prev) => {
      const printedLengthMm = Math.max(0, Math.round((prev.printedLengthMm + deltaMm) * 10) / 10);
      const next: RollTrackerState = { ...prev, printedLengthMm };
      saveRollTracker(next);
      return next;
    });
  }, []);

  const handleSaveSheetPreset = useCallback(
    (name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const newPreset: SheetPreset = {
        id: uid('preset'),
        name: cleanName,
        w: scene.label.w,
        h: scene.label.h,
        density: scene.density,
        speed: scene.speed,
        dither: scene.dither,
        bleed: scene.bleed,
        borderless: Boolean(scene.borderless),
        nup: { ...scene.nup },
        builtin: false,
        createdAt: Date.now(),
      };
      setSheetPresets((prev) => {
        const next = [...prev, newPreset];
        saveSheetPresets(next);
        return next;
      });
      appendLog('info', 'scene', `Saved sheet preset "${cleanName}"`, `${newPreset.w}×${newPreset.h}mm · D${newPreset.density} S${newPreset.speed}`);
      showToast(`Saved preset "${cleanName}"`);
    },
    [scene, appendLog, showToast]
  );

  const handleDeleteSheetPreset = useCallback(
    (id: string) => {
      setSheetPresets((prev) => {
        const target = prev.find((p) => p.id === id);
        if (!target || target.builtin) return prev;
        const next = prev.filter((p) => p.id !== id);
        saveSheetPresets(next);
        showToast(`Deleted preset "${target.name}"`);
        return next;
      });
    },
    [showToast]
  );

  const selectedElement = useMemo(
    () => scene.elements.find((e) => e.id === selectedId) || null,
    [scene.elements, selectedId]
  );

  return {
    sheetPresets,
    rollTracker,
    snippets,
    selectedElement,
    handleSelectElement,
    handleChangeElement,
    handleAddElement,
    handleDuplicateElement,
    handleDuplicateAtPosition,
    handleDeleteElement,
    handleReorderElement,
    handleCenterElement,
    handleSaveSnippet,
    handleInsertSnippet,
    handleDeleteSnippet,
    handleCopyElement,
    handlePasteElements,
    handlePromoteOverlayToText,
    handleTrimHeight,
    handleApplySheetPreset,
    handleSaveSheetPreset,
    handleDeleteSheetPreset,
    handleSelectRollPreset,
    handleToggleRollResetOnApply,
    handleManualResetRoll,
    handleChangeRollTotalLengthM,
    handleConsumeRollLength,
    handleAdjustRollLength,
  };
}
