import { useCallback, useState } from 'react';
import type {
  LabelScene,
  PrinterStatus,
  SceneElement,
  SheetPreset,
} from '../types/studio';
import { downloadBlob, STORAGE_KEYS, uid } from '../utils/storage';
import { requestServerPreview } from '../utils/assetClient';
import {
  CLI_HELP_LINES,
  type StudioLogEntry,
  type StudioLogLevel,
  type StudioLogSource,
  tokenizeCommand,
} from '../utils/studioLog';
import type { AddElementKind } from './useElementActions';

export interface UseCliRunnerParams {
  scene: LabelScene;
  setScene: React.Dispatch<React.SetStateAction<LabelScene>>;
  selectedId: string | null;
  printer: PrinterStatus;
  sheetPresets: SheetPreset[];
  serverAssetsCount: number;
  unreferencedAssetCount: number;
  previewSeqRef: React.MutableRefObject<number>;
  setLogs: React.Dispatch<React.SetStateAction<StudioLogEntry[]>>;
  appendLog: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pollPrinter: (explicitUrl?: string) => Promise<void>;
  handleUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  handleTrimHeight: () => Promise<void>;
  handleApplySheetPreset: (preset: SheetPreset) => void;
  handleSaveSheetPreset: (name: string) => void;
  handleDeleteSheetPreset: (id: string) => void;
  handleOpenPrintReview: (mode?: 'label' | 'divide') => void;
  handleRunAssetGc: () => Promise<void>;
  refreshServerAssets: () => Promise<void>;
  handleSelectElement: (id: string | null) => void;
  handleChangeElement: (
    id: string,
    patch: Partial<SceneElement>,
    commit?: boolean,
    historyLabel?: string
  ) => void;
  handleAddElement: (kind: AddElementKind) => void;
  handleDeleteElement: (id: string) => void;
  pushHistory: (nextScene: LabelScene, label: string, thumbUrl?: string | null) => void;
}

export function useCliRunner({
  scene,
  setScene,
  selectedId,
  printer,
  sheetPresets,
  serverAssetsCount,
  unreferencedAssetCount,
  previewSeqRef,
  setLogs,
  appendLog,
  setInspectorOpen,
  pollPrinter,
  handleUpdateScene,
  handleTrimHeight,
  handleApplySheetPreset,
  handleSaveSheetPreset,
  handleDeleteSheetPreset,
  handleOpenPrintReview,
  handleRunAssetGc,
  refreshServerAssets,
  handleSelectElement,
  handleChangeElement,
  handleAddElement,
  handleDeleteElement,
  pushHistory,
}: UseCliRunnerParams) {
  const [cliHistory, setCliHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.terminalHistory);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
    } catch {
      return [];
    }
  });

  // Strictly-scoped CLI command executor (invokes exact same client actions & /api/* endpoints; no OS shell)
  const handleRunCliCommand = useCallback(
    async (raw: string) => {
      const nextHist = [raw, ...cliHistory.filter((h) => h !== raw)].slice(0, 40);
      setCliHistory(nextHist);
      try {
        localStorage.setItem(STORAGE_KEYS.terminalHistory, JSON.stringify(nextHist));
      } catch {
        // ignore
      }
      appendLog('info', 'cli', `> ${raw}`);
      const args = tokenizeCommand(raw);
      if (args.length === 0) return;
      const cmd = args[0].toLowerCase();

      if (cmd === 'help' || cmd === '?') {
        CLI_HELP_LINES.forEach((line) => appendLog('info', 'cli', line));
        return;
      }
      if (cmd === 'clear') {
        setLogs([]);
        return;
      }
      if (cmd === 'status') {
        appendLog(
          printer.connected ? 'info' : 'warn',
          'printer',
          printer.connected ? `Connected (${printer.model || 'FICHERO_6181'})` : 'Bridge offline',
          `label ${scene.label.w}×${scene.label.h}mm · D${scene.density} S${scene.speed} · ${scene.elements.length} el(s)`
        );
        return;
      }
      if (cmd === 'battery') {
        appendLog(
          'info',
          'printer',
          printer.batteryPct !== null ? `Battery: ${printer.batteryPct}%` : 'Battery: unavailable (bridge offline)'
        );
        return;
      }
      if (cmd === 'sn' || cmd === 'serial') {
        appendLog('info', 'printer', `Serial: ${printer.serial || 'unavailable'}`);
        return;
      }
      if (cmd === 'version' || cmd === 'fw') {
        appendLog('info', 'printer', `Firmware: ${printer.firmware || 'unavailable'}`);
        return;
      }
      if (cmd === 'poll') {
        await pollPrinter();
        return;
      }
      if (cmd === 'density') {
        const val = Number(args[1]);
        if (!Number.isFinite(val) || val < 1 || val > 10) {
          appendLog('error', 'cli', 'Usage: density <1-10>');
          return;
        }
        handleUpdateScene({ density: Math.round(val) }, `CLI density ${Math.round(val)}`);
        return;
      }
      if (cmd === 'speed') {
        const val = Number(args[1]);
        if (!Number.isFinite(val) || val < 1 || val > 5) {
          appendLog('error', 'cli', 'Usage: speed <1-5>');
          return;
        }
        handleUpdateScene({ speed: Math.round(val) }, `CLI speed ${Math.round(val)}`);
        return;
      }
      if (cmd === 'preset') {
        const sub = (args[1] || '').toLowerCase();
        if (!sub || sub === 'list' || sub === 'ls') {
          sheetPresets.forEach((p) => {
            appendLog(
              'info',
              'scene',
              `${p.builtin ? '[builtin]' : '[saved]  '} ${p.name}`,
              `${p.w}×${p.h}mm · D${p.density} S${p.speed} · ${p.dither}`
            );
          });
          return;
        }
        if (sub === 'save') {
          const name = args.slice(2).join(' ').trim();
          if (!name) {
            appendLog('error', 'cli', 'Usage: preset save <name>');
            return;
          }
          handleSaveSheetPreset(name);
          return;
        }
        if (sub === 'del' || sub === 'delete' || sub === 'rm') {
          const name = args.slice(2).join(' ').trim().toLowerCase();
          const match = sheetPresets.find((p) => p.name.toLowerCase() === name || p.id === name);
          if (!match) {
            appendLog('error', 'cli', `Preset not found: ${args.slice(2).join(' ')}`);
            return;
          }
          if (match.builtin) {
            appendLog('warn', 'cli', `Cannot delete built-in preset "${match.name}"`);
            return;
          }
          handleDeleteSheetPreset(match.id);
          appendLog('info', 'scene', `Deleted preset "${match.name}"`);
          return;
        }
        const targetName = (sub === 'load' ? args.slice(2).join(' ') : args.slice(1).join(' ')).trim().toLowerCase();
        const match = sheetPresets.find((p) => p.name.toLowerCase() === targetName || p.id === targetName);
        if (!match) {
          appendLog('error', 'cli', `Preset not found: ${targetName || '(empty)'}. Try "preset list"`);
          return;
        }
        handleApplySheetPreset(match);
        appendLog('info', 'scene', `Loaded preset "${match.name}"`, `${match.w}×${match.h}mm · D${match.density} S${match.speed}`);
        return;
      }
      if (cmd === 'fit') {
        await handleTrimHeight();
        appendLog('info', 'scene', 'Fitted label height to ink bounds');
        return;
      }
      if (cmd === 'preview') {
        const seq = ++previewSeqRef.current;
        const controller = new AbortController();
        try {
          const srv = await requestServerPreview(scene, seq, controller.signal);
          appendLog('info', 'preview', `POST /api/preview seq=${seq}`, `${srv.widthDots}×${srv.heightDots} dots`);
        } catch (err) {
          appendLog('error', 'preview', 'POST /api/preview failed', err instanceof Error ? err.message : String(err));
        }
        return;
      }
      if (cmd === 'print') {
        handleOpenPrintReview('label');
        const idx = args.indexOf('--copies');
        const copiesNote = idx !== -1 && args[idx + 1] ? ` (requested ${args[idx + 1]} copies)` : '';
        appendLog('info', 'print', `Opened Print Review confirm modal${copiesNote}`);
        return;
      }
      if (cmd === 'assets') {
        if (args[1] === 'gc') {
          await handleRunAssetGc();
          return;
        }
        await refreshServerAssets();
        appendLog(
          'info',
          'assets',
          `${serverAssetsCount} stored asset(s)`,
          `${unreferencedAssetCount} unreferenced`
        );
        return;
      }
      if (cmd === 'export' && args[1] === 'json') {
        downloadBlob(
          new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' }),
          `fichero_scene_${scene.label.w}x${scene.label.h}.json`
        );
        appendLog('info', 'scene', 'Exported scene JSON');
        return;
      }
      if (cmd === 'ls') {
        if (scene.elements.length === 0) {
          appendLog('info', 'scene', '(no elements)');
          return;
        }
        scene.elements.forEach((e, i) => {
          const sel = e.id === selectedId ? '*' : ' ';
          appendLog('info', 'scene', `${sel}[${i}] ${e.id} (${e.type})`, `${e.x},${e.y}mm w=${e.w}`);
        });
        return;
      }
      if (cmd === 'select') {
        const target = args[1];
        if (!target || target === 'none') {
          handleSelectElement(null);
          appendLog('info', 'scene', 'Selection cleared (Sheet Setup)');
          return;
        }
        const found = scene.elements.find((e) => e.id === target);
        if (!found) {
          appendLog('error', 'cli', `Element not found: ${target}`);
          return;
        }
        handleSelectElement(found.id);
        setInspectorOpen(true);
        appendLog('info', 'scene', `Selected ${found.id}`);
        return;
      }
      if (cmd === 'set') {
        const target = args[1];
        const found = scene.elements.find((e) => e.id === target);
        if (!found) {
          appendLog('error', 'cli', 'Usage: set <id> x=5 y=10 w=30 h=12 [angle=0] [opacity=1]');
          return;
        }
        const patch: Record<string, unknown> = {};
        for (const pair of args.slice(2)) {
          const eq = pair.indexOf('=');
          if (eq === -1) continue;
          const k = pair.slice(0, eq).trim();
          const vRaw = pair.slice(eq + 1).trim();
          if (['x', 'y', 'w', 'h', 'angle', 'opacity', 'size'].includes(k)) {
            const num = Number(vRaw);
            if (!Number.isFinite(num)) {
              appendLog('error', 'cli', `Invalid number for ${k}: ${vRaw}`);
              return;
            }
            patch[k] = num;
          } else if (k === 'text' || k === 'data' || k === 'template') {
            patch[k] = vRaw;
          } else if (k === 'locked' || k === 'visible' || k === 'invert') {
            patch[k] = vRaw === 'true' || vRaw === '1';
          }
        }
        if (Object.keys(patch).length === 0) {
          appendLog('error', 'cli', 'No valid key=value pairs provided.');
          return;
        }
        handleChangeElement(found.id, patch as Partial<SceneElement>, true, `CLI set ${found.id}`);
        appendLog('info', 'scene', `Updated ${found.id}`, JSON.stringify(patch));
        return;
      }
      if (cmd === 'add') {
        const kind = (args[1] || '').toLowerCase();
        const textArg = args.slice(2).join(' ').trim();
        if (kind === 'text') {
          const id = uid('text');
          const el: SceneElement = {
            id,
            type: 'text',
            x: 4,
            y: 4,
            w: Math.min(42, scene.label.w - 6),
            text: textArg || 'New Label Text',
            size: 4,
            font: 'Plus Jakarta Sans',
            align: 'center',
            bold: false,
            wrap: true,
          };
          setScene((prev) => {
            const next = { ...prev, elements: [...prev.elements, el] };
            pushHistory(next, 'CLI add text');
            return next;
          });
          handleSelectElement(id);
          appendLog('info', 'scene', `Added text ${id}`, `"${el.text}"`);
          return;
        }
        if (kind === 'qr' || kind === 'barcode') {
          const id = uid(kind);
          const el: SceneElement = {
            id,
            type: 'barcode',
            x: kind === 'qr' ? 15 : 6,
            y: 12,
            w: kind === 'qr' ? 18 : Math.min(36, scene.label.w - 8),
            h: kind === 'qr' ? 18 : 13,
            data: textArg || (kind === 'qr' ? 'https://fichero.local/6181' : '123456789012'),
            format: kind === 'qr' ? 'qr' : 'code128',
            showText: kind !== 'qr',
          };
          setScene((prev) => {
            const next = { ...prev, elements: [...prev.elements, el] };
            pushHistory(next, `CLI add ${kind}`);
            return next;
          });
          handleSelectElement(id);
          appendLog('info', 'scene', `Added ${kind} ${id}`, el.data);
          return;
        }
        if (['counter', 'markdown', 'svg', 'ruler', 'line', 'rect', 'ellipse'].includes(kind)) {
          handleAddElement(kind as 'counter' | 'markdown' | 'svg' | 'ruler' | 'line' | 'rect' | 'ellipse');
          return;
        }
        appendLog('error', 'cli', `Unknown element kind: ${kind}. Try: text, counter, qr, barcode, markdown, svg, ruler, line, rect, ellipse`);
        return;
      }
      if (cmd === 'del' || cmd === 'rm' || cmd === 'delete') {
        const target = args[1] || selectedId;
        if (!target || !scene.elements.some((e) => e.id === target)) {
          appendLog('error', 'cli', `Element not found: ${target || '(none selected)'}`);
          return;
        }
        handleDeleteElement(target);
        appendLog('info', 'scene', `Deleted ${target}`);
        return;
      }

      appendLog('error', 'cli', `Unknown command: "${cmd}". Type "help" for studio commands.`);
    },
    [
      cliHistory,
      setLogs,
      appendLog,
      printer,
      scene,
      setScene,
      selectedId,
      sheetPresets,
      serverAssetsCount,
      unreferencedAssetCount,
      previewSeqRef,
      setInspectorOpen,
      pollPrinter,
      handleUpdateScene,
      handleTrimHeight,
      handleApplySheetPreset,
      handleSaveSheetPreset,
      handleDeleteSheetPreset,
      handleOpenPrintReview,
      handleRunAssetGc,
      refreshServerAssets,
      handleSelectElement,
      handleChangeElement,
      handleAddElement,
      handleDeleteElement,
      pushHistory,
    ]
  );

  return {
    cliHistory,
    handleRunCliCommand,
  };
}
