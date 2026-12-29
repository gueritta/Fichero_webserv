import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DOTS_PER_MM,
  MAX_WIDTH_DOTS,
  MAX_WIDTH_MM,
  type LabelScene,
  type PrinterStatus,
  type PrintJob,
  type TopPanelTab,
} from '../types/studio';
import {
  createDefaultPrinterStatus,
  loadJobs,
  saveJobs,
  STORAGE_KEYS,
  uid,
} from '../utils/storage';
import type {
  PacketTelemetry,
  StudioLogEntry,
  StudioLogLevel,
  StudioLogSource,
} from '../utils/studioLog';
import {
  fetchHeadWidths,
  printerClient,
  type HeadWidths,
} from '../utils/printerClient';

export interface UsePrinterAndQueueParams {
  topPanelOpen: boolean;
  topPanelTab: TopPanelTab;
  showToast: (msg: string) => void;
  missingAssetsCount: number;
  reviewOpen: boolean;
  setReviewOpen: (open: boolean) => void;
  setReviewInitialMode: (mode: 'label' | 'divide') => void;
  cropMode: boolean;
  setCropMode: (v: boolean) => void;
  cutoutMode: boolean;
  setCutoutMode: (v: boolean) => void;
  eraserMode: boolean;
  setEraserMode: (v: boolean) => void;
  cancelPendingPreviewRef: React.MutableRefObject<() => void>;
}

export function usePrinterAndQueue({
  topPanelOpen,
  topPanelTab,
  showToast,
  missingAssetsCount,
  reviewOpen,
  setReviewOpen,
  setReviewInitialMode,
  cropMode,
  setCropMode,
  cutoutMode,
  setCutoutMode,
  eraserMode,
  setEraserMode,
  cancelPendingPreviewRef,
}: UsePrinterAndQueueParams) {
  const [logs, setLogs] = useState<StudioLogEntry[]>(() => [
    {
      id: uid('log'),
      ts: Date.now(),
      level: 'info',
      source: 'engine',
      message: 'Fichero Studio ready',
      detail: `${DOTS_PER_MM.toFixed(2)} dots/mm · max ${MAX_WIDTH_MM} mm (${MAX_WIDTH_DOTS} dots)`,
    },
  ]);
  const [unreadTerminalAlert, setUnreadTerminalAlert] = useState(false);
  const [packetTelemetry, setPacketTelemetry] = useState<PacketTelemetry | null>(null);
  const [headWidths, setHeadWidths] = useState<HeadWidths | null>(null);
  const [jobs, setJobs] = useState<PrintJob[]>(() => loadJobs());

  // FR-3 / FR-15 Live Printer Bridge status
  const [printer, setPrinter] = useState<PrinterStatus>(() => createDefaultPrinterStatus());
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [transportKind, setTransportKind] = useState<'webble' | 'bridge'>('bridge');
  const [, setWebBleTick] = useState(0);
  const [cancellingPrint, setCancellingPrint] = useState(false);

  const appendLog = useCallback(
    (level: StudioLogLevel, source: StudioLogSource, message: string, detail?: string) => {
      setLogs((prev) => {
        const next = [...prev, { id: uid('log'), ts: Date.now(), level, source, message, detail }];
        return next.length > 300 ? next.slice(next.length - 300) : next;
      });
      if ((level === 'error' || level === 'warn') && !(topPanelOpen && topPanelTab === 'terminal')) {
        setUnreadTerminalAlert(true);
      }
    },
    [topPanelOpen, topPanelTab]
  );

  // Clear unread alert when viewing Terminal tab
  useEffect(() => {
    if (topPanelOpen && topPanelTab === 'terminal') setUnreadTerminalAlert(false);
  }, [topPanelOpen, topPanelTab]);

  // Auto-detect the transport once on boot, then poll whichever backend is active.
  const pollPrinter = useCallback(async (explicitUrl?: string) => {
    const base = (explicitUrl ?? printer.bridgeUrl).trim().replace(/\/$/, '');
    const kind = printerClient.getTransportKind();
    setTransportKind(kind);

    const st = await printerClient.status(base || undefined);
    const batteryPct = st.battery;
    if (!st.online && !base && kind === 'bridge') {
      setPrinter((prev) => ({ ...prev, connected: false, lastChecked: Date.now(), lastError: null }));
      return;
    }
    setPrinter((prev) => ({
      ...prev,
      bridgeUrl: base,
      connected: st.online,
      lastChecked: Date.now(),
      lastError: st.lastError,
      model: st.model || prev.model || 'FICHERO_6181',
      firmware: st.version || prev.firmware,
      serial: st.serial || prev.serial,
      batteryPct,
      density: typeof st.density === 'number' ? st.density : prev.density,
      speed: typeof st.speed === 'number' ? st.speed : prev.speed,
      shutTimeMin: typeof st.shutTimeMin === 'number' ? st.shutTimeMin : null,
      batteryHistory:
        batteryPct !== null
          ? [...prev.batteryHistory.slice(-29), { t: Date.now(), pct: batteryPct }]
          : prev.batteryHistory,
    }));
    if (st.online) {
      appendLog(
        'info',
        'printer',
        `printer status via ${kind}`,
        `${st.model || 'FICHERO_6181'}${batteryPct !== null ? ` · ${batteryPct}%` : ''}`
      );
      if (kind === 'bridge') {
        void fetchHeadWidths().then((hw) => {
          if (hw) setHeadWidths(hw);
        });
      }
    } else if (st.lastError) {
      appendLog('warn', 'printer', `printer status failed via ${kind}`, st.lastError);
    }
  }, [printer.bridgeUrl, appendLog]);

  // Detect once: Web Bluetooth (phone) vs HTTP bridge (desktop/LAN), then poll.
  useEffect(() => {
    let stop = false;
    (async () => {
      const choice = await printerClient.detect();
      if (stop) return;
      setTransportKind(choice.kind);
      if (choice.kind === 'bridge') {
        setPrinter((prev) => ({ ...prev, bridgeUrl: choice.bridgeUrl || prev.bridgeUrl }));
      }
      appendLog('info', 'printer', `transport: ${choice.kind}`, choice.reason);
      await pollPrinter();
    })();
    const id = window.setInterval(() => pollPrinter(), 15000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [pollPrinter, appendLog]);

  // FR-14 Job logging
  const createJobLogger = useCallback(
    (scene: LabelScene) =>
      (entry: {
        copies: number;
        mode: 'single' | 'nup' | 'divide' | 'batch';
        status: 'queued' | 'sent' | 'exported' | 'failed';
        widthDots: number;
        heightDots: number;
        note?: string;
        thumbUrl?: string;
      }) => {
        const job: PrintJob = {
          id: uid('job'),
          timestamp: Date.now(),
          labelName: `${scene.label.w}×${scene.label.h} mm`,
          copies: entry.copies,
          density: scene.density,
          speed: scene.speed,
          widthDots: entry.widthDots,
          heightDots: entry.heightDots,
          mode: entry.mode,
          status: entry.status,
          note: entry.note,
          sceneJson: JSON.stringify(scene),
          thumbUrl: entry.thumbUrl,
        };
        setJobs((prev) => {
          const next = [job, ...prev].slice(0, 40);
          saveJobs(next);
          return next;
        });
      },
    []
  );

  const handleDeleteJob = useCallback((id: string) => {
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== id);
      saveJobs(next);
      return next;
    });
  }, []);

  const handleClearJobs = useCallback(() => {
    setJobs([]);
    saveJobs([]);
  }, []);

  const handleCancelPrint = useCallback(async () => {
    const hadActiveUi = reviewOpen || cropMode || cutoutMode || eraserMode;
    cancelPendingPreviewRef.current();
    if (reviewOpen) setReviewOpen(false);
    if (cropMode) setCropMode(false);
    if (cutoutMode) setCutoutMode(false);
    if (eraserMode) setEraserMode(false);

    const kind = printerClient.getTransportKind();
    const base = printer.bridgeUrl.trim().replace(/\/$/, '');
    if (kind === 'bridge' && base) {
      setCancellingPrint(true);
      try {
        const res = await printerClient.cancel();
        if (!res.ok) throw new Error(res.error || 'cancel failed');
        appendLog('warn', 'print', 'POST /api/cancel OK', 'Print job cancelled');
        showToast('Print cancel sent to printer bridge');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog('error', 'print', 'POST /api/cancel failed', msg);
        showToast(`Cancel failed: ${msg}`);
      } finally {
        setCancellingPrint(false);
      }
      return;
    }

    if (hadActiveUi) {
      appendLog('warn', 'print', 'Cancelled active print review / tool');
      showToast('Cancelled');
    } else if (jobs.some((j) => j.status === 'queued')) {
      appendLog('warn', 'print', 'Cancel requested while bridge offline', 'Tap Fichero to open Queue and remove staged jobs');
      showToast('Bridge offline — tap Fichero to open Queue');
    } else {
      appendLog('info', 'print', 'Cancel requested — no active print job');
      showToast('No active print job');
    }
  }, [
    reviewOpen,
    cropMode,
    cutoutMode,
    eraserMode,
    printer.bridgeUrl,
    jobs,
    appendLog,
    showToast,
    setReviewOpen,
    setCropMode,
    setCutoutMode,
    setEraserMode,
    cancelPendingPreviewRef,
  ]);

  const handleSaveBridgeUrl = useCallback(
    (url: string) => {
      try {
        localStorage.setItem(STORAGE_KEYS.bridgeUrl, url);
      } catch {
        // ignore
      }
      printerClient.setChoice('bridge', url);
      setTransportKind('bridge');
      setPrinter((prev) => ({ ...prev, bridgeUrl: url }));
      void pollPrinter(url);
      showToast(url ? 'Updated bridge URL' : 'Switched to offline export mode');
    },
    [pollPrinter, showToast]
  );

  const handleSaveThreshold = useCallback((pct: number) => {
    try {
      localStorage.setItem(STORAGE_KEYS.lowBattery, String(pct));
    } catch {
      // ignore
    }
    setPrinter((prev) => ({ ...prev, lowBatteryThreshold: pct }));
  }, []);

  const handleConnectWebBle = useCallback(async () => {
    try {
      await printerClient.connectWebBle();
      setWebBleTick((n) => n + 1);
      showToast('Printer connected (Web Bluetooth)');
      await pollPrinter();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Web Bluetooth connect failed');
    }
  }, [pollPrinter, showToast]);

  const handleUseWebBle = useCallback(() => {
    printerClient.setChoice('webble');
    setTransportKind('webble');
    setWebBleTick((n) => n + 1);
    showToast('Transport: Web Bluetooth');
    void pollPrinter();
  }, [pollPrinter, showToast]);

  const handleUseBridge = useCallback(() => {
    printerClient.setChoice('bridge', printer.bridgeUrl);
    setTransportKind('bridge');
    showToast('Transport: HTTP bridge');
    void pollPrinter();
  }, [printer.bridgeUrl, pollPrinter, showToast]);

  const handleOpenPrintReview = useCallback(
    (mode: 'label' | 'divide' = 'label') => {
      setReviewInitialMode(mode);
      setReviewOpen(true);
    },
    [setReviewInitialMode, setReviewOpen]
  );

  const terminalHasAlert = unreadTerminalAlert || missingAssetsCount > 0;
  const queuedCount = useMemo(() => jobs.filter((j) => j.status === 'queued').length, [jobs]);
  const printInProgress = cancellingPrint || reviewOpen;

  return {
    logs,
    setLogs,
    appendLog,
    packetTelemetry,
    setPacketTelemetry,
    headWidths,
    jobs,
    createJobLogger,
    handleDeleteJob,
    handleClearJobs,
    printer,
    printerModalOpen,
    setPrinterModalOpen,
    transportKind,
    pollPrinter,
    cancellingPrint,
    handleCancelPrint,
    handleSaveBridgeUrl,
    handleSaveThreshold,
    handleConnectWebBle,
    handleUseWebBle,
    handleUseBridge,
    handleOpenPrintReview,
    terminalHasAlert,
    queuedCount,
    printInProgress,
  };
}
