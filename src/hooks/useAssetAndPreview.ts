import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DOTS_PER_MM,
  MAX_WIDTH_DOTS,
  type FontRef,
  type HistoryNode,
  type ImageElement,
  type ImageToolTab,
  type LabelScene,
  type MarkdownElement,
  type MissingAssetFlag,
  type PreviewQuality,
  type ServerAssetRecord,
  type SvgElement,
} from '../types/studio';
import {
  clearImageCacheFor,
  encodeGsV0,
  makeThumbnailDataUrl,
  renderScene,
} from '../engine/thermalEngine';
import { DEFAULT_CURVE } from '../engine/curveMath';
import { generateSamplePhotoDataUrl } from '../engine/sampleAssets';
import { clamp, PREVIEW_QUALITY_PRESETS, round1, uid } from '../utils/storage';
import {
  fetchServerAssets,
  registerUploadedFontFace,
  requestServerPreview,
  runAssetGc,
  uploadFontAsset,
  uploadImageAsset,
} from '../utils/assetClient';
import {
  buildDensityPacketHex,
  buildGsV0HeaderHex,
  buildSpeedPacketHex,
  estimateInkCoveragePct,
  formatHex,
  type PacketTelemetry,
  type StudioLogLevel,
  type StudioLogSource,
} from '../utils/studioLog';
import { SAMPLE_SVG_MARKUP, sanitizeSvgMarkup } from '../utils/svgSanitizer';
import { BUILTIN_PRESETS, cloneStyleConfig } from '../markdown/themes';

export interface UseAssetAndPreviewParams {
  scene: LabelScene;
  setScene: React.Dispatch<React.SetStateAction<LabelScene>>;
  selectedId: string | null;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  serialNumber?: string;
  previewQuality?: PreviewQuality;
  cropMode: boolean;
  cutoutMode: boolean;
  eraserMode: boolean;
  activeHistoryId: string | null;
  setHistoryNodes: React.Dispatch<React.SetStateAction<HistoryNode[]>>;
  appendLog: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  setPacketTelemetry: React.Dispatch<React.SetStateAction<PacketTelemetry | null>>;
  setMissingAssets: React.Dispatch<React.SetStateAction<MissingAssetFlag[]>>;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setImageToolTab: React.Dispatch<React.SetStateAction<ImageToolTab>>;
  pushHistory: (nextScene: LabelScene, label: string, thumbUrl?: string | null) => void;
  handleChangeElement: (
    id: string,
    patch: Partial<import('../types/studio').SceneElement>,
    commit?: boolean,
    historyLabel?: string
  ) => void;
  showToast: (msg: string) => void;
}

export function useAssetAndPreview({
  scene,
  setScene,
  selectedId,
  setSelectedId,
  serialNumber,
  previewQuality = 'balanced',
  cropMode,
  cutoutMode,
  eraserMode,
  activeHistoryId,
  setHistoryNodes,
  appendLog,
  setPacketTelemetry,
  setMissingAssets,
  setInspectorOpen,
  setImageToolTab,
  pushHistory,
  handleChangeElement,
  showToast,
}: UseAssetAndPreviewParams) {
  const [inkCanvas, setInkCanvas] = useState<HTMLCanvasElement | null>(null);
  const [selectedHistogram, setSelectedHistogram] = useState<number[] | undefined>(undefined);
  const [elementWarnings, setElementWarnings] = useState<Record<string, string[]>>({});
  const [serverAssets, setServerAssets] = useState<ServerAssetRecord[]>([]);
  const [unreferencedAssetCount, setUnreferencedAssetCount] = useState<number>(0);

  const previewSeqRef = useRef(0);
  const previewTimerRef = useRef<number | null>(null);
  const previewDraftTimerRef = useRef<number | null>(null);
  const previewDraftLastRunRef = useRef(0);
  const previewAbortRef = useRef<AbortController | null>(null);

  const cancelPendingPreview = useCallback(() => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewDraftTimerRef.current) {
      window.clearTimeout(previewDraftTimerRef.current);
      previewDraftTimerRef.current = null;
    }
    previewAbortRef.current?.abort();
  }, []);

  const refreshServerAssets = useCallback(async () => {
    try {
      const data = await fetchServerAssets();
      setServerAssets(data.assets);
      setUnreferencedAssetCount(data.unreferencedCount);
      for (const a of data.assets) {
        if (a.kind === 'font') {
          const fam = a.originalName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[^a-zA-Z0-9\- ]+/g, ' ').trim();
          if (fam) void registerUploadedFontFace(fam, a.url);
        }
      }
    } catch {
      // offline/transient
    }
  }, []);

  // Exclude purely visual `scene.bleed` guide overlay so toggling it never forces a full raster re-render.
  const renderSceneInput = useMemo<LabelScene>(
    () => ({
      label: scene.label,
      bleed: false,
      borderless: scene.borderless,
      dither: scene.dither,
      density: scene.density,
      speed: scene.speed,
      nup: scene.nup,
      elements: scene.elements,
    }),
    [scene.label, scene.borderless, scene.dither, scene.density, scene.speed, scene.nup, scene.elements]
  );

  // FR-16 Two-tier progressive 1-bit preview pipeline driven by workspace previewQuality:
  // 1) Fast throttled live draft for responsiveness while dragging curves/sliders
  // 2) Settled render (up to 24 MP / 8192 px cap) + telemetry/thumbnail/server validation
  useEffect(() => {
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    if (previewDraftTimerRef.current) window.clearTimeout(previewDraftTimerRef.current);

    const preset =
      PREVIEW_QUALITY_PRESETS.find((p) => p.id === previewQuality) ?? PREVIEW_QUALITY_PRESETS[1];
    const clampScale = (desiredScale: number, maxPx: number, maxSide: number) => {
      const rawW = renderSceneInput.label.w * DOTS_PER_MM * desiredScale;
      const rawH = renderSceneInput.label.h * DOTS_PER_MM * desiredScale;
      let s = 1;
      if (rawW > maxSide) s = Math.min(s, maxSide / rawW);
      if (rawH > maxSide) s = Math.min(s, maxSide / rawH);
      const rawArea = rawW * rawH;
      if (rawArea > maxPx) s = Math.min(s, Math.sqrt(maxPx / rawArea));
      return Math.max(0.2, desiredScale * s);
    };

    const draftScale = clampScale(preset.draftScale, 6_000_000, 4096);
    const settledScale = clampScale(preset.settledScale, 24_000_000, 8192);

    const DRAFT_THROTTLE_MS = 32;
    const settleDelay = cropMode || cutoutMode || eraserMode ? 200 : 140;
    const elapsed = performance.now() - previewDraftLastRunRef.current;
    const draftDelay = elapsed >= DRAFT_THROTTLE_MS ? 0 : DRAFT_THROTTLE_MS - elapsed;

    // Tier 1: Fast responsive live draft (no network/GSv0/thumbnail overhead)
    previewDraftTimerRef.current = window.setTimeout(async () => {
      previewDraftLastRunRef.current = performance.now();
      const seq = ++previewSeqRef.current;
      try {
        const draftRes = await renderScene(renderSceneInput, {
          scaleFactor: draftScale,
          copyIndex: 0,
          serialNumber,
          selectedImageId: selectedId,
          isDraft: true,
        });
        if (seq !== previewSeqRef.current) return;
        setInkCanvas(draftRes.inkCanvas);
        if (draftRes.histogram) setSelectedHistogram(draftRes.histogram);
      } catch {
        // Settled pass will log any persistent error
      }
    }, draftDelay);

    // Tier 2: Settled render at selected workspace preview quality
    previewTimerRef.current = window.setTimeout(async () => {
      previewAbortRef.current?.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      const seq = ++previewSeqRef.current;

      // Validate/resolve asset references on server in parallel
      requestServerPreview(renderSceneInput, seq, controller.signal)
        .then((srv) => {
          if (seq !== previewSeqRef.current) return;
          if (Array.isArray(srv.missingAssets)) {
            setMissingAssets(srv.missingAssets);
            if (srv.missingAssets.length > 0) {
              appendLog(
                'warn',
                'assets',
                `${srv.missingAssets.length} missing asset reference(s)`,
                srv.missingAssets.map((m) => m.elementId).join(', ')
              );
            }
          }
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (seq === previewSeqRef.current) {
            appendLog('warn', 'preview', 'Server /api/preview offline', 'Using local 1-bit renderer');
          }
        });

      const t0 = performance.now();
      try {
        const res = await renderScene(renderSceneInput, {
          scaleFactor: settledScale,
          copyIndex: 0,
          serialNumber,
          selectedImageId: selectedId,
        });
        if (seq !== previewSeqRef.current) return;
        const durationMs = Math.round(performance.now() - t0);
        setInkCanvas(res.inkCanvas);
        setSelectedHistogram(res.histogram);
        setElementWarnings(res.warnings || {});

        const rawNativeW = res.widthDots;
        const rawNativeH = res.heightDots;
        const printNativeW = renderSceneInput.borderless
          ? MAX_WIDTH_DOTS
          : Math.min(MAX_WIDTH_DOTS, rawNativeW);
        const printNativeH =
          rawNativeW > 0 && printNativeW !== rawNativeW
            ? Math.max(16, Math.round(rawNativeH * (printNativeW / rawNativeW)))
            : rawNativeH;
        const wBytes = Math.ceil(printNativeW / 8);
        const gsEst = encodeGsV0(res.canvas);
        setPacketTelemetry({
          ts: Date.now(),
          label: `${renderSceneInput.borderless ? 'Borderless 1648d' : `${renderSceneInput.label.w}×${renderSceneInput.label.h} mm`} (${preset.label} ${settledScale.toFixed(1)}×)`,
          widthDots: printNativeW,
          heightDots: printNativeH,
          wBytes,
          totalBytes: Math.round((printNativeW * printNativeH) / 8),
          durationMs,
          inkCoveragePct: estimateInkCoveragePct(res.canvas),
          density: renderSceneInput.density,
          speed: renderSceneInput.speed,
          commands: [
            { name: 'Density (10 FF 10 00 d)', hex: buildDensityPacketHex(renderSceneInput.density) },
            { name: 'Speed (10 FF C0 s)', hex: buildSpeedPacketHex(renderSceneInput.speed) },
            { name: 'GS v 0 header (full-res)', hex: buildGsV0HeaderHex(wBytes, printNativeH) },
          ],
          rasterHexHead: formatHex(gsEst.bytes, 48),
        });

        const warnItems = Object.entries(res.warnings || {}).flatMap(([elId, list]) =>
          list.map((w) => `${elId}: ${w}`)
        );
        if (warnItems.length > 0) {
          appendLog('warn', 'engine', `${warnItems.length} thermal safety warning(s)`, warnItems[0]);
        }

        if (activeHistoryId) {
          const thumb = makeThumbnailDataUrl(res.canvas, 68);
          setHistoryNodes((prev) =>
            prev.map((n) => (n.id === activeHistoryId && !n.thumbUrl ? { ...n, thumbUrl: thumb } : n))
          );
        }
      } catch (err) {
        appendLog('error', 'preview', 'Preview render failed', err instanceof Error ? err.message : String(err));
      }
    }, settleDelay);

    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
      if (previewDraftTimerRef.current) window.clearTimeout(previewDraftTimerRef.current);
    };
  }, [
    renderSceneInput,
    selectedId,
    serialNumber,
    previewQuality,
    cropMode,
    cutoutMode,
    eraserMode,
    activeHistoryId,
    appendLog,
    setHistoryNodes,
    setMissingAssets,
    setPacketTelemetry,
  ]);

  const insertImageData = useCallback(
    (src: string, natW: number, natH: number, label = 'Add image') => {
      const id = uid('img');
      const maxW = Math.min(44, scene.label.w - 4);
      const ratio = natH / Math.max(1, natW);
      const w = round1(maxW);
      const h = round1(clamp(w * ratio, 10, Math.max(12, scene.label.h - 4)));
      const el: ImageElement = {
        id,
        type: 'image',
        x: round1((scene.label.w - w) / 2),
        y: round1(clamp((scene.label.h - h) / 2, 1, scene.label.h - 4)),
        w,
        h,
        src,
        naturalW: natW,
        naturalH: natH,
        image: {
          curve: DEFAULT_CURVE.map((p) => [p[0], p[1]]),
          dither: 'inherit',
          filter: 'none',
          fit: 'contain',
          thresholdBias: 0,
        },
      };
      setScene((prev) => {
        const next = { ...prev, elements: [...prev.elements, el] };
        pushHistory(next, label);
        return next;
      });
      setSelectedId(id);
      setImageToolTab('adjust');
      showToast('Image added — use Rotate, Crop, Curves, Filter, Divide, or Mask');
    },
    [scene.label.w, scene.label.h, setScene, setSelectedId, setImageToolTab, pushHistory, showToast]
  );

  const handleUploadImage = useCallback(
    async (file: File) => {
      try {
        const up = await uploadImageAsset(file);
        const id = uid('img');
        const maxW = Math.min(44, scene.label.w - 4);
        const ratio = up.naturalH / Math.max(1, up.naturalW);
        const w = round1(maxW);
        const h = round1(clamp(w * ratio, 10, Math.max(12, scene.label.h - 4)));
        const el: ImageElement = {
          id,
          type: 'image',
          x: round1((scene.label.w - w) / 2),
          y: round1(clamp((scene.label.h - h) / 2, 1, scene.label.h - 4)),
          w,
          h,
          src: up.url,
          asset: up.asset,
          naturalW: up.naturalW,
          naturalH: up.naturalH,
          image: {
            curve: DEFAULT_CURVE.map((p) => [p[0], p[1]]),
            dither: 'inherit',
            filter: 'none',
            fit: 'contain',
            thresholdBias: 0,
          },
        };
        setScene((prev) => {
          const next = { ...prev, elements: [...prev.elements, el] };
          pushHistory(next, 'Upload image');
          return next;
        });
        setSelectedId(id);
        setImageToolTab('adjust');
        setInspectorOpen(true);
        void refreshServerAssets();
        showToast(up.deduplicated ? 'Image added (reused stored copy)' : 'Image stored on server & added');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Image upload failed');
      }
    },
    [
      scene.label.w,
      scene.label.h,
      setScene,
      setSelectedId,
      setImageToolTab,
      setInspectorOpen,
      pushHistory,
      showToast,
      refreshServerAssets,
    ]
  );

  // Vendor catalogue: a picked preview (/api/proxy?url=… or a catalogue image URL) is
  // fetched, stored as a normal managed asset, then inserted as an image element.
  const handleCatalogueInsert = useCallback(
    async (src: string, name: string) => {
      if (!src) {
        showToast('Catalogue item has no preview art');
        return;
      }
      try {
        const resp = await fetch(src);
        if (!resp.ok) throw new Error(`preview fetch ${resp.status}`);
        const blob = await resp.blob();
        const type = blob.type || 'image/png';
        const safeName = (name || 'catalogue').replace(/[^\w-]+/g, '_') || 'catalogue';
        const file = new File([blob], `${safeName}.png`, { type });
        await handleUploadImage(file);
        showToast(`"${name}" added from catalogue`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Catalogue insert failed');
      }
    },
    [handleUploadImage, showToast]
  );

  const handleReplaceImage = useCallback(
    async (id: string, file: File) => {
      try {
        const up = await uploadImageAsset(file);
        clearImageCacheFor(up.url);
        handleChangeElement(
          id,
          { src: up.url, asset: up.asset, naturalW: up.naturalW, naturalH: up.naturalH, crop: undefined, mask: undefined },
          true,
          'Replace / relink image'
        );
        setMissingAssets((prev) => prev.filter((m) => m.elementId !== id));
        void refreshServerAssets();
        showToast(up.deduplicated ? 'Relinked to stored image' : 'Replaced image on server');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not replace image');
      }
    },
    [handleChangeElement, setMissingAssets, showToast, refreshServerAssets]
  );

  const handleUploadFontFile = useCallback(
    async (file: File): Promise<FontRef | null> => {
      try {
        const up = await uploadFontAsset(file);
        void refreshServerAssets();
        showToast(up.deduplicated ? `Font "${up.familyName}" ready (deduplicated)` : `Uploaded font "${up.familyName}"`);
        return {
          family: up.familyName,
          assetId: up.asset.id,
          path: up.asset.path,
          fallback: 'Plus Jakarta Sans',
        };
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Font upload failed');
        return null;
      }
    },
    [refreshServerAssets, showToast]
  );

  const handleUploadSvgFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.svg')) {
        showToast('Please select a .svg file');
        return;
      }
      if (file.size === 0 || file.size > 1024 * 1024) {
        showToast('SVG file must be between 1 byte and 1 MB');
        return;
      }
      try {
        const raw = await file.text();
        const res = sanitizeSvgMarkup(raw);
        if (res.error) {
          showToast(res.error);
          return;
        }
        const ratio = res.viewBox.h / Math.max(1, res.viewBox.w);
        const w = round1(Math.min(28, scene.label.w - 6));
        const h = round1(clamp(w * ratio, 6, scene.label.h - 4));
        const id = uid('svg');
        const el: SvgElement = {
          id,
          type: 'svg',
          x: round1((scene.label.w - w) / 2),
          y: 4,
          w,
          h,
          markup: res.markup,
          originalName: file.name,
          viewBox: res.viewBox,
          preserveAspectRatio: true,
          colorMode: 'auto',
          threshold: 128,
          dither: 'inherit',
        };
        setScene((prev) => {
          const next = { ...prev, elements: [...prev.elements, el] };
          pushHistory(next, `Import ${file.name}`);
          return next;
        });
        setSelectedId(id);
        setInspectorOpen(true);
        showToast(res.strippedCount > 0 ? `Imported & sanitized ${file.name}` : `Imported ${file.name}`);
      } catch {
        showToast('Could not read SVG file');
      }
    },
    [scene.label.w, scene.label.h, setScene, setSelectedId, setInspectorOpen, pushHistory, showToast]
  );

  const handleUploadMarkdownFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.md') && !lower.endsWith('.txt')) {
        showToast('Please select a .md or .txt file');
        return;
      }
      if (file.size === 0 || file.size > 2 * 1024 * 1024) {
        showToast('File must be between 1 byte and 2 MB');
        return;
      }
      try {
        const text = await file.text();
        if (!text.trim()) {
          showToast('File contains no text');
          return;
        }
        const id = uid('md');
        const el: MarkdownElement = {
          id,
          type: 'markdown',
          x: 2,
          y: 2,
          w: Math.min(46, scene.label.w - 4),
          h: Math.min(30, scene.label.h - 4),
          source: text,
          originalName: file.name,
          styles: cloneStyleConfig(BUILTIN_PRESETS[0].config),
        };
        setScene((prev) => {
          const next = { ...prev, elements: [...prev.elements, el] };
          pushHistory(next, `Import ${file.name}`);
          return next;
        });
        setSelectedId(id);
        setInspectorOpen(true);
        showToast(`Added Markdown from ${file.name}`);
      } catch {
        showToast('Could not read Markdown file');
      }
    },
    [scene.label.w, scene.label.h, setScene, setSelectedId, setInspectorOpen, pushHistory, showToast]
  );

  const handleRunAssetGc = useCallback(async () => {
    try {
      const res = await runAssetGc();
      await refreshServerAssets();
      showToast(
        res.deleted > 0
          ? `Cleaned ${res.deleted} unused asset(s) (${Math.round(res.freedBytes / 1024)} KB)`
          : 'All stored assets are in use'
      );
      appendLog('info', 'assets', 'POST /api/assets/gc', `deleted ${res.deleted}, freed ${Math.round(res.freedBytes / 1024)} KB`);
    } catch {
      showToast('Asset cleanup failed');
      appendLog('error', 'assets', 'POST /api/assets/gc failed');
    }
  }, [refreshServerAssets, showToast, appendLog]);

  const handleInsertSamplePhoto = useCallback(() => {
    const sample = generateSamplePhotoDataUrl();
    insertImageData(sample.src, sample.w, sample.h, 'Insert calibration photo');
  }, [insertImageData]);

  const serverFonts = useMemo(
    () => serverAssets.filter((a) => a.kind === 'font'),
    [serverAssets]
  );

  return {
    inkCanvas,
    selectedHistogram,
    elementWarnings,
    serverAssets,
    serverFonts,
    unreferencedAssetCount,
    previewSeqRef,
    cancelPendingPreview,
    refreshServerAssets,
    handleUploadImage,
    handleCatalogueInsert,
    handleReplaceImage,
    handleUploadFontFile,
    handleUploadSvgFile,
    handleUploadMarkdownFile,
    handleRunAssetGc,
    handleInsertSamplePhoto,
  };
}
