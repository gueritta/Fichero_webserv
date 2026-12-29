import { useEffect, useState } from 'react';
import { MAX_WIDTH_DOTS, type LabelScene } from '../types/studio';
import { encodeGsV0, renderScene } from '../engine/thermalEngine';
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
import {
  renderSplitStrips,
  type SplitPlan,
  type SplitStrip,
} from '../utils/printSplitPdf';

interface UsePrintPreviewRendererOptions {
  open: boolean;
  scene: LabelScene;
  splitEnabled: boolean;
  splitPlan: SplitPlan;
  previewCopyIdx: number;
  copies: number;
  serialNumber: string | null;
  onLog?: (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => void;
  onTelemetry?: (t: PacketTelemetry) => void;
  onToast: (msg: string) => void;
}

export interface SplitStripPreview {
  index: number;
  url: string;
  widthDots: number;
  heightDots: number;
  widthMm: number;
  heightMm: number;
}

export function usePrintPreviewRenderer({
  open,
  scene,
  splitEnabled,
  splitPlan,
  previewCopyIdx,
  copies,
  serialNumber,
  onLog,
  onTelemetry,
  onToast,
}: UsePrintPreviewRendererOptions) {
  const [rendering, setRendering] = useState(false);
  const [downscaled, setDownscaled] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [nativeCanvas, setNativeCanvas] = useState<HTMLCanvasElement | null>(null);
  const [splitStrips, setSplitStrips] = useState<SplitStrip[]>([]);
  const [stripPreviews, setStripPreviews] = useState<SplitStripPreview[]>([]);
  const [copyPreviewUrls, setCopyPreviewUrls] = useState<Record<number, string>>({});
  const [dims, setDims] = useState({ w: 0, h: 0, gsBytes: 0, wBytes: 0 });

  // Clear cached counter copy previews whenever scene or serial changes
  useEffect(() => {
    setCopyPreviewUrls({});
  }, [scene, serialNumber, splitEnabled, open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);

    const run = async () => {
      const t0 = performance.now();
      try {
        const clampedCopyIdx = Math.min(previewCopyIdx, Math.max(0, copies - 1));
        const trimMargins = Boolean(scene.borderless && !splitEnabled);
        const targetWidthDots = trimMargins ? MAX_WIDTH_DOTS : undefined;
        if (splitEnabled) {
          const { strips, contactSheet, downscaled: wasDownscaled } = await renderSplitStrips(
            scene,
            splitPlan,
            {
              copyIndex: clampedCopyIdx,
              serialNumber,
              maxWidthDots: MAX_WIDTH_DOTS,
            }
          );
          if (cancelled) return;
          setSplitStrips(strips);
          setStripPreviews(
            strips.map((s) => ({
              index: s.index,
              url: s.canvas.toDataURL('image/png'),
              widthDots: s.widthDots,
              heightDots: s.heightDots,
              widthMm: s.widthMm,
              heightMm: s.heightMm,
            }))
          );
          setDownscaled(wasDownscaled);
          setNativeCanvas(contactSheet);
          setPreviewDataUrl(contactSheet.toDataURL('image/png'));
          const totalBytes = strips.reduce((sum, s) => sum + encodeGsV0(s.canvas).bytes.length, 0);
          const wDots = strips[0]?.widthDots || 0;
          const hDots = strips[0]?.heightDots || 0;
          const wBytes = Math.ceil(wDots / 8);
          setDims({ w: wDots, h: hDots, gsBytes: totalBytes, wBytes });
          onTelemetry?.({
            ts: Date.now(),
            label: `Split ${strips.length} full-width prints`,
            widthDots: wDots,
            heightDots: hDots,
            wBytes,
            totalBytes,
            durationMs: Math.round(performance.now() - t0),
            density: scene.density,
            speed: scene.speed,
            commands: [
              { name: 'Density (10 FF 10 00 d)', hex: buildDensityPacketHex(scene.density) },
              { name: 'Speed (10 FF C0 s)', hex: buildSpeedPacketHex(scene.speed) },
              { name: 'GS v 0 strip header', hex: buildGsV0HeaderHex(wBytes, hDots) },
            ],
            rasterHexHead: strips[0] ? formatHex(encodeGsV0(strips[0].canvas).bytes, 48) : '',
          });
        } else {
          const res = await renderScene(scene, {
            scaleFactor: 1.0,
            copyIndex: clampedCopyIdx,
            serialNumber,
            targetWidthDots,
            maxWidthDots: MAX_WIDTH_DOTS,
            trimMargins,
          });
          if (cancelled) return;
          const dataUrl = res.canvas.toDataURL('image/png');
          setSplitStrips([]);
          setStripPreviews([]);
          setDownscaled(false);
          setNativeCanvas(res.canvas);
          setPreviewDataUrl(dataUrl);
          setCopyPreviewUrls((prev) => ({ ...prev, [clampedCopyIdx]: dataUrl }));
          const gs = encodeGsV0(res.canvas);
          const durationMs = Math.round(performance.now() - t0);
          setDims({
            w: res.canvas.width,
            h: res.canvas.height,
            gsBytes: gs.bytes.length,
            wBytes: gs.widthBytes,
          });
          onTelemetry?.({
            ts: Date.now(),
            label: scene.borderless ? `Borderless ${MAX_WIDTH_DOTS}d native` : `${scene.label.w}×${scene.label.h} mm native`,
            widthDots: res.canvas.width,
            heightDots: res.canvas.height,
            wBytes: gs.widthBytes,
            totalBytes: gs.bytes.length,
            durationMs,
            inkCoveragePct: estimateInkCoveragePct(res.canvas),
            density: scene.density,
            speed: scene.speed,
            commands: [
              { name: 'Density (10 FF 10 00 d)', hex: buildDensityPacketHex(scene.density) },
              { name: 'Speed (10 FF C0 s)', hex: buildSpeedPacketHex(scene.speed) },
              { name: 'GS v 0 raster header', hex: buildGsV0HeaderHex(gs.widthBytes, gs.heightDots) },
            ],
            rasterHexHead: formatHex(gs.bytes, 48),
          });

          // Pre-render up to 12 distinct counter copies in the background for smooth horizontal browsing
          const hasCounter = scene.elements.some((e) => e.type === 'counter');
          if (hasCounter && copies > 1) {
            const limit = Math.min(copies, 12);
            for (let idx = 0; idx < limit; idx++) {
              if (cancelled || idx === clampedCopyIdx) continue;
              const copyRes = await renderScene(scene, {
                scaleFactor: 1.0,
                copyIndex: idx,
                serialNumber,
                targetWidthDots,
                maxWidthDots: MAX_WIDTH_DOTS,
                trimMargins,
              });
              if (cancelled) return;
              const copyUrl = copyRes.canvas.toDataURL('image/png');
              setCopyPreviewUrls((prev) => (prev[idx] ? prev : { ...prev, [idx]: copyUrl }));
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onLog?.('error', 'print', 'Print preview render failed', msg);
        onToast(`Preview render failed: ${msg}`);
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [open, splitEnabled, splitPlan, scene, previewCopyIdx, copies, serialNumber, onToast, onLog, onTelemetry]);

  return {
    rendering,
    downscaled,
    previewDataUrl,
    nativeCanvas,
    splitStrips,
    stripPreviews,
    copyPreviewUrls,
    dims,
  };
}
