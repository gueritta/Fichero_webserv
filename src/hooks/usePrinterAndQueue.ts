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
  type BleConnectPhase,
  type BleDeviceSummary,
  type HeadWidths,
} from '../utils/printerClient';
import type { PrintJobLogPayload } from '../utils/printExport';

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
  onAdjustRollLength?: (deltaMm: number) => void;
  onConnected?: () => void;
}

export interface RollFeedState {
  active: boolean;
  direction: 'forward' | 'reverse';
  targetMm: number;
  movedMm: number;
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
  onAdjustRollLength,
  onConnected,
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
  const [activeJobId, setActiveJobId] = useState<string | null>(() => {
    const initial = loadJobs();
    return initial.find((j) => j.status === 'printing' || j.status === 'paused')?.id ?? null;
  });
  const [activeJobElapsedSec, setActiveJobElapsedSec] = useState(0);

  // FR-3 / FR-15 Live Printer Bridge status
  const [printer, setPrinter] = useState<PrinterStatus>(() => createDefaultPrinterStatus());
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [transportKind, setTransportKind] = useState<'webble' | 'bridge'>('bridge');
  const [, setWebBleTick] = useState(0);
  const [blePhase, setBlePhase] = useState<BleConnectPhase>(() => printerClient.getWebBlePhase());
  const [bleDetail, setBleDetail] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(() => printerClient.getWebBleError());
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(() => printerClient.getWebBleDeviceName());
  const [rememberedBleDevices, setRememberedBleDevices] = useState<BleDeviceSummary[]>([]);
  const [cancellingPrint, setCancellingPrint] = useState(false);
  const [rollFeedState, setRollFeedState] = useState<RollFeedState | null>(null);

  const refreshRememberedBle = useCallback(async () => {
    const list = await printerClient.getRememberedBleDevices();
    setRememberedBleDevices(list);
  }, []);

  useEffect(() => {
    const unsub = printerClient.onWebBleStateChange(() => {
      const connected = printerClient.isWebBleConnected();
      setBlePhase(printerClient.getWebBlePhase());
      setBleError(printerClient.getWebBleError());
      setBleDeviceName(printerClient.getWebBleDeviceName());
      setWebBleTick((n) => n + 1);
      if (printerClient.getTransportKind() === 'webble' && !connected) {
        setPrinter((prev) => (prev.connected ? { ...prev, connected: false, lastChecked: Date.now() } : prev));
      }
      void refreshRememberedBle();
    });
    void refreshRememberedBle();
    return unsub;
  }, [refreshRememberedBle]);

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

  const activeJob = useMemo(
    () => (activeJobId ? jobs.find((j) => j.id === activeJobId) ?? null : null),
    [jobs, activeJobId]
  );

  // Tick elapsed timer every 1s only while active job is actively printing
  useEffect(() => {
    if (!activeJob) {
      setActiveJobElapsedSec(0);
      return;
    }
    if (typeof activeJob.elapsedSec === 'number' && activeJob.status === 'paused') {
      setActiveJobElapsedSec(activeJob.elapsedSec);
      return;
    }
    if (activeJob.status !== 'printing') return;
    const baseElapsed = activeJob.elapsedSec ?? 0;
    const startRef = activeJob.startedAt ?? activeJob.timestamp;
    setActiveJobElapsedSec(Math.max(baseElapsed, Math.floor((Date.now() - startRef) / 1000)));
    const id = window.setInterval(() => {
      setActiveJobElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeJob?.id, activeJob?.status]);

  // FR-14 Job logging
  const createJobLogger = useCallback(
    (scene: LabelScene) =>
      (entry: PrintJobLogPayload): PrintJob => {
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
          dpi: entry.dpi,
          pages: entry.pages,
          totalBytes: entry.totalBytes,
          transport: entry.transport,
          dither: entry.dither ?? scene.dither,
          startedAt: entry.startedAt,
          finishedAt: entry.finishedAt,
          elapsedSec: 0,
          note: entry.note,
          sceneJson: JSON.stringify(scene),
          thumbUrl: entry.thumbUrl,
        };
        setJobs((prev) => {
          const next = [job, ...prev].slice(0, 40);
          saveJobs(next);
          return next;
        });
        if (entry.status === 'printing' || entry.status === 'paused') {
          setActiveJobId(job.id);
          setActiveJobElapsedSec(0);
        }
        return job;
      },
    []
  );

  const updateJobStatus = useCallback(
    (
      id: string,
      status: PrintJob['status'],
      patch?: Partial<
        Pick<
          PrintJob,
          'note' | 'finishedAt' | 'widthDots' | 'heightDots' | 'dpi' | 'pages' | 'totalBytes' | 'elapsedSec' | 'startedAt'
        >
      >
    ) => {
      setJobs((prev) => {
        const next = prev.map((j) => (j.id === id ? { ...j, status, ...patch } : j));
        saveJobs(next);
        return next;
      });
      if (status === 'printing' || status === 'paused') {
        setActiveJobId(id);
      } else {
        setActiveJobId((cur) => (cur === id ? null : cur));
      }
    },
    []
  );

  const handlePauseResumeJob = useCallback(
    (id: string) => {
      const target = jobs.find((j) => j.id === id);
      if (!target) return;
      if (target.status === 'printing') {
        updateJobStatus(id, 'paused', {
          elapsedSec: activeJobElapsedSec,
          note: 'Paused locally in Live Monitor (hardware pause depends on printer/bridge)',
        });
        appendLog('warn', 'print', `Job paused locally (${target.labelName})`, 'Firmware/bridge pause may not stop buffered lines');
        showToast('Job paused in monitor (local tracking)');
      } else if (target.status === 'paused') {
        updateJobStatus(id, 'printing', {
          startedAt: Date.now() - activeJobElapsedSec * 1000,
          elapsedSec: activeJobElapsedSec,
          note: `Resumed monitoring (${target.transport || 'bridge'})`,
        });
        appendLog('info', 'print', `Job resumed (${target.labelName})`);
        showToast('Job resumed');
      }
    },
    [jobs, activeJobElapsedSec, updateJobStatus, appendLog, showToast]
  );

  const handleAbortJob = useCallback(
    async (id: string) => {
      const target = jobs.find((j) => j.id === id);
      if (!target) return;
      const kind = printerClient.getTransportKind();
      let note = 'Aborted from Live Monitor';
      if (kind === 'bridge' && printer.connected) {
        setCancellingPrint(true);
        try {
          const res = await printerClient.cancel();
          if (!res.ok) {
            note = `Aborted locally (bridge cancel failed: ${res.error || 'error'})`;
            appendLog('warn', 'print', 'Bridge cancel error on abort', res.error || 'error');
          } else {
            note = 'Aborted via HTTP bridge';
            appendLog('warn', 'print', 'POST /api/cancel OK', target.labelName);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          note = `Aborted locally (bridge cancel failed: ${msg})`;
          appendLog('error', 'print', 'Bridge cancel exception', msg);
        } finally {
          setCancellingPrint(false);
        }
      } else if (kind === 'webble') {
        note = 'Aborted in monitor (Web Bluetooth does not support remote cancel)';
        appendLog('warn', 'print', 'Abort requested on Web Bluetooth', 'Remote hardware cancel is unsupported over WebBLE');
      }
      updateJobStatus(id, 'aborted', {
        finishedAt: Date.now(),
        elapsedSec: activeJobElapsedSec,
        note,
      });
      showToast(note);
    },
    [jobs, printer.connected, activeJobElapsedSec, updateJobStatus, appendLog, showToast]
  );

  const handleAbortAndEditJob = useCallback(
    async (id: string): Promise<PrintJob | null> => {
      const target = jobs.find((j) => j.id === id) ?? null;
      if (!target) return null;
      await handleAbortJob(id);
      return target;
    },
    [jobs, handleAbortJob]
  );

  const handleDismissActiveJob = useCallback(
    (id: string) => {
      const target = jobs.find((j) => j.id === id);
      if (!target) return;
      updateJobStatus(id, 'sent', {
        finishedAt: Date.now(),
        elapsedSec: activeJobElapsedSec,
        note: target.transport
          ? `Sent via ${target.transport} (${target.widthDots}×${target.heightDots} dots${target.dpi ? ` · ${target.dpi} DPI` : ''})`
          : 'Completed',
      });
      appendLog('info', 'print', `Job marked complete (${target.labelName})`);
    },
    [jobs, activeJobElapsedSec, updateJobStatus, appendLog]
  );

  const handleDeleteJob = useCallback((id: string) => {
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== id);
      saveJobs(next);
      return next;
    });
    setActiveJobId((cur) => (cur === id ? null : cur));
  }, []);

  const handleClearJobs = useCallback(() => {
    setJobs([]);
    saveJobs([]);
    setActiveJobId(null);
    setActiveJobElapsedSec(0);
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

  const handleConnectWebBle = useCallback(
    async (acceptAll = true) => {
      setBleError(null);
      setBleDetail(acceptAll ? 'Scanning all Bluetooth devices…' : 'Scanning for nearby printers…');
      try {
        const dev = await printerClient.connectWebBle({
          acceptAll,
          onPhase: (phase, detail) => {
            setBlePhase(phase);
            if (detail) setBleDetail(detail);
          },
        });
        setBleDeviceName(dev.name);
        setWebBleTick((n) => n + 1);
        setTransportKind('webble');
        printerClient.setChoice('webble');
        setPrinter((prev) => ({
          ...prev,
          connected: true,
          model: dev.name || prev.model,
          lastChecked: Date.now(),
          lastError: null,
        }));
        appendLog('info', 'printer', `Connected via Web Bluetooth`, dev.name);
        showToast(`Connected to ${dev.name}`);
        onConnected?.();
        await refreshRememberedBle();
        await pollPrinter();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Web Bluetooth connect failed';
        setBleError(msg);
        setBleDetail(null);
        appendLog('warn', 'printer', 'Web Bluetooth connect failed', msg);
        showToast(msg);
      }
    },
    [pollPrinter, refreshRememberedBle, appendLog, showToast, onConnected]
  );

  const handleReconnectWebBle = useCallback(
    async (deviceId?: string) => {
      setBleError(null);
      setBleDetail('Reconnecting to saved printer…');
      try {
        const dev = await printerClient.reconnectWebBle(deviceId, (phase, detail) => {
          setBlePhase(phase);
          if (detail) setBleDetail(detail);
        });
        setBleDeviceName(dev.name);
        setWebBleTick((n) => n + 1);
        setTransportKind('webble');
        printerClient.setChoice('webble');
        setPrinter((prev) => ({
          ...prev,
          connected: true,
          model: dev.name || prev.model,
          lastChecked: Date.now(),
          lastError: null,
        }));
        appendLog('info', 'printer', `Reconnected via Web Bluetooth`, dev.name);
        showToast(`Connected to ${dev.name}`);
        onConnected?.();
        await refreshRememberedBle();
        await pollPrinter();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Reconnect failed';
        setBleError(msg);
        setBleDetail(null);
        appendLog('warn', 'printer', 'Web Bluetooth reconnect failed', msg);
        showToast(msg);
      }
    },
    [pollPrinter, refreshRememberedBle, appendLog, showToast, onConnected]
  );

  const handleDisconnectWebBle = useCallback(async () => {
    await printerClient.disconnectWebBle();
    setBlePhase('idle');
    setBleDetail(null);
    setBleError(null);
    setWebBleTick((n) => n + 1);
    setPrinter((prev) => ({ ...prev, connected: false, lastChecked: Date.now() }));
    await refreshRememberedBle();
    showToast('Printer disconnected');
  }, [refreshRememberedBle, showToast]);

  const handleForgetWebBle = useCallback(
    async (deviceId?: string) => {
      await printerClient.forgetWebBle(deviceId);
      setBleDeviceName(printerClient.getWebBleDeviceName());
      setBleError(null);
      setBleDetail(null);
      setWebBleTick((n) => n + 1);
      await refreshRememberedBle();
      showToast('Removed saved Bluetooth printer');
    },
    [refreshRememberedBle, showToast]
  );

  const handleUseWebBle = useCallback(() => {
    printerClient.setChoice('webble');
    setTransportKind('webble');
    setWebBleTick((n) => n + 1);
    void refreshRememberedBle();
    showToast('Transport: Web Bluetooth');
    void pollPrinter();
  }, [pollPrinter, refreshRememberedBle, showToast]);

  const handleUseBridge = useCallback(() => {
    printerClient.setChoice('bridge', printer.bridgeUrl);
    setTransportKind('bridge');
    showToast('Transport: HTTP bridge');
    void pollPrinter();
  }, [printer.bridgeUrl, pollPrinter, showToast]);

  const handleStopFeed = useCallback(() => {
    printerClient.stopFeed();
    appendLog('warn', 'printer', 'Paper roll motion stopped by user');
  }, [appendLog]);

  const handleFeedRoll = useCallback(
    async (direction: 'forward' | 'reverse', mm: number) => {
      if (rollFeedState?.active) return;
      const isOnline =
        printer.connected || (transportKind === 'webble' && printerClient.isWebBleConnected());
      if (!isOnline) {
        showToast('Connect a printer first to move the roll');
        return;
      }
      const safeMm = Math.max(1, Math.round(mm));
      const label = safeMm >= 10 ? `${safeMm / 10} cm` : `${safeMm} mm`;
      const actionVerb = direction === 'forward' ? 'Unroll' : 'Retract';
      const escCmd = direction === 'forward' ? '10 FF FE 01 · 1B 4A n · 10 FF FE 45' : '10 FF FE 01 · 1B 4B n · 10 FF FE 45';

      setRollFeedState({ active: true, direction, targetMm: safeMm, movedMm: 0 });
      appendLog(
        'packet',
        'printer',
        `${actionVerb} ${label}`,
        `${transportKind === 'webble' ? `${escCmd} via Web Bluetooth` : 'POST /api/feed'}`
      );

      try {
        const res = await printerClient.feedRoll(direction, safeMm, (movedMm) => {
          setRollFeedState((prev) => (prev ? { ...prev, movedMm } : prev));
        });
        const movedMm = res.movedMm || 0;
        if (movedMm > 0 && onAdjustRollLength) {
          onAdjustRollLength(direction === 'forward' ? movedMm : -movedMm);
        }
        if (res.aborted) {
          const movedLabel = movedMm >= 10 ? `${(movedMm / 10).toFixed(1)} cm` : `${Math.round(movedMm)} mm`;
          appendLog('warn', 'printer', `${actionVerb} stopped at ${movedLabel}`);
          showToast(`Stopped at ${movedLabel}`);
        } else if (!res.ok) {
          appendLog('error', 'printer', `${actionVerb} failed`, res.error || 'Unknown error');
          showToast(`${actionVerb} failed: ${res.error || 'error'}`);
        } else {
          appendLog('info', 'printer', `${actionVerb} complete (${label})`);
          showToast(direction === 'forward' ? `Unrolled ${label}` : `Retracted ${label}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog('error', 'printer', `${actionVerb} error`, msg);
        showToast(`${actionVerb} failed: ${msg}`);
      } finally {
        setRollFeedState(null);
      }
    },
    [rollFeedState?.active, printer.connected, transportKind, onAdjustRollLength, appendLog, showToast]
  );

  const handleOpenPrintReview = useCallback(
    (mode: 'label' | 'divide' = 'label') => {
      setReviewInitialMode(mode);
      setReviewOpen(true);
    },
    [setReviewInitialMode, setReviewOpen]
  );

  const terminalHasAlert = unreadTerminalAlert || missingAssetsCount > 0;
  const queuedCount = useMemo(() => jobs.filter((j) => j.status === 'queued').length, [jobs]);
  const hasActiveJob = activeJob !== null;
  const activeJobPaused = activeJob?.status === 'paused';
  const printInProgress = cancellingPrint || reviewOpen || activeJob?.status === 'printing';

  return {
    logs,
    setLogs,
    appendLog,
    packetTelemetry,
    setPacketTelemetry,
    headWidths,
    jobs,
    activeJob,
    activeJobElapsedSec,
    hasActiveJob,
    activeJobPaused,
    createJobLogger,
    updateJobStatus,
    handlePauseResumeJob,
    handleAbortJob,
    handleAbortAndEditJob,
    handleDismissActiveJob,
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
    handleReconnectWebBle,
    handleDisconnectWebBle,
    handleForgetWebBle,
    blePhase,
    bleDetail,
    bleError,
    bleDeviceName,
    rememberedBleDevices,
    handleUseWebBle,
    handleUseBridge,
    handleOpenPrintReview,
    terminalHasAlert,
    queuedCount,
    printInProgress,
    rollFeedState,
    handleFeedRoll,
    handleStopFeed,
  };
}
