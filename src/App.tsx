import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  NARROW_BREAKPOINT_PX,
  ZOOM_STEP_FACTOR,
} from './constants/studioConfig';
import { StudioTopBar } from './components/shell/StudioTopBar';
import { LeftFlyoutHost } from './components/shell/LeftFlyoutHost';
import { FloatingBottomDock } from './components/shell/FloatingBottomDock';
import { StudioToast } from './components/shell/StudioToast';
import {
  type DitherMode,
  DOTS_PER_MM,
  MAX_WIDTH_DOTS,
  type LabelScene,
  type MissingAssetFlag,
  type PreviewQuality,
  type PrintJob,
  SCREEN_PX_PER_MM,
} from './types/studio';
import {
  getClipboardElementCount,
  loadDebugMode,
  loadDefaultDither,
  loadPreviewQuality,
  saveDebugMode,
  saveDefaultDither,
  savePreviewQuality,
} from './utils/storage';
import { printerClient } from './utils/printerClient';
import { useShellLayout } from './hooks/useShellLayout';
import { usePrinterAndQueue } from './hooks/usePrinterAndQueue';
import { useHistoryStack } from './hooks/useHistoryStack';
import { useElementActions } from './hooks/useElementActions';
import { useAssetAndPreview } from './hooks/useAssetAndPreview';
import { useCliRunner } from './hooks/useCliRunner';
import { useStudioShortcuts } from './hooks/useStudioShortcuts';
import { AddPalette } from './components/AddPalette';
import { CataloguePanel } from './components/CataloguePanel';
import { SnippetsPanel } from './components/SnippetsPanel';
import { BottomPanel } from './components/BottomPanel';
import { TopPanel } from './components/TopPanel';
import { LabelStage } from './components/LabelStage';
import { InspectorPanel } from './components/InspectorPanel';
import { PrintReviewModal } from './components/PrintReviewModal';
import { PrinterInfoModal } from './components/PrinterInfoModal';

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [missingAssets, setMissingAssets] = useState<MissingAssetFlag[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewInitialMode, setReviewInitialMode] = useState<'label' | 'divide'>('label');
  const [defaultDither, setDefaultDither] = useState<DitherMode>(() => loadDefaultDither());
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>(() => loadPreviewQuality());
  const [debugMode, setDebugMode] = useState<boolean>(() => loadDebugMode());
  const [monitorSubTabReq, setMonitorSubTabReq] = useState<{
    subTab: 'overview' | 'link' | 'terminal' | 'queue';
    seq: number;
  }>({ subTab: 'overview', seq: 0 });

  // Lightweight refs bridging imperative cross-hook calls without circular dependencies
  const sceneRef = useRef<LabelScene | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const cancelPendingPreviewRef = useRef<() => void>(() => {});
  const refreshServerAssetsRef = useRef<() => Promise<void>>(async () => {});
  const adjustRollLengthRef = useRef<(deltaMm: number) => void>(() => {});
  const onConnectedRef = useRef<() => void>(() => {});
  const prevConnectedRef = useRef<boolean>(false);
  const hadPrintWorkRef = useRef<boolean>(false);

  const shell = useShellLayout({ sceneRef, selectedIdRef });

  const pq = usePrinterAndQueue({
    topPanelOpen: shell.topPanelOpen,
    topPanelTab: shell.topPanelTab,
    showToast: shell.showToast,
    missingAssetsCount: missingAssets.length,
    reviewOpen,
    setReviewOpen,
    setReviewInitialMode,
    cropMode: shell.cropMode,
    setCropMode: shell.setCropMode,
    cutoutMode: shell.cutoutMode,
    setCutoutMode: shell.setCutoutMode,
    eraserMode: shell.eraserMode,
    setEraserMode: shell.setEraserMode,
    cancelPendingPreviewRef,
    onAdjustRollLength: useCallback((deltaMm: number) => adjustRollLengthRef.current(deltaMm), []),
    onConnected: useCallback(() => onConnectedRef.current(), []),
  });

  const onHydrateAssets = useCallback(() => refreshServerAssetsRef.current(), []);
  const onClearSelection = useCallback(() => setSelectedId(null), []);

  const history = useHistoryStack({
    showToast: shell.showToast,
    appendLog: pq.appendLog,
    onHydrateAssets,
    onMissingAssets: setMissingAssets,
    onClearSelection,
  });

  sceneRef.current = history.scene;
  selectedIdRef.current = selectedId;

  const actions = useElementActions({
    scene: history.scene,
    setScene: history.setScene,
    selectedId,
    setSelectedId,
    pushHistory: history.pushHistory,
    handleUpdateScene: history.handleUpdateScene,
    appendLog: pq.appendLog,
    showToast: shell.showToast,
    inspectorPinned: shell.inspectorPinned,
    inspectorTab: shell.inspectorTab,
    setInspectorOpen: shell.setInspectorOpen,
    setInspectorTab: shell.setInspectorTab,
    setBottomOpen: shell.setBottomOpen,
    setBottomExpandedMobile: shell.setBottomExpandedMobile,
    setLeftRailTab: shell.setLeftRailTab,
    setClipboardCount: shell.setClipboardCount,
  });

  adjustRollLengthRef.current = actions.handleAdjustRollLength;

  const assets = useAssetAndPreview({
    scene: history.scene,
    setScene: history.setScene,
    selectedId,
    setSelectedId,
    serialNumber: pq.printer.serial ?? undefined,
    previewQuality,
    cropMode: shell.cropMode,
    cutoutMode: shell.cutoutMode,
    eraserMode: shell.eraserMode,
    activeHistoryId: history.activeHistoryId,
    setHistoryNodes: history.setHistoryNodes,
    appendLog: pq.appendLog,
    setPacketTelemetry: pq.setPacketTelemetry,
    setMissingAssets,
    setInspectorOpen: shell.setInspectorOpen,
    setImageToolTab: shell.setImageToolTab,
    pushHistory: history.pushHistory,
    handleChangeElement: actions.handleChangeElement,
    showToast: shell.showToast,
  });

  cancelPendingPreviewRef.current = assets.cancelPendingPreview;
  refreshServerAssetsRef.current = assets.refreshServerAssets;

  const handleMaskAllPanelsToCanvas = useCallback(() => {
    shell.setTopPanelOpen(false);
    shell.setTopPanelExpandedMobile(false);
    shell.setLeftRailTab(null);
    shell.setInspectorOpen(false);
    shell.setBottomOpen(false);
    shell.setBottomExpandedMobile(false);
    setReviewOpen(false);
    pq.setPrinterModalOpen(false);
    window.requestAnimationFrame(() => shell.fitZoomToStage());
  }, [
    shell.setTopPanelOpen,
    shell.setTopPanelExpandedMobile,
    shell.setLeftRailTab,
    shell.setInspectorOpen,
    shell.setBottomOpen,
    shell.setBottomExpandedMobile,
    shell.fitZoomToStage,
    pq.setPrinterModalOpen,
  ]);

  onConnectedRef.current = handleMaskAllPanelsToCanvas;

  // When a bridge / WiFi connection completes while the network panel is open,
  // mask all panels and show the clean default canvas.
  useEffect(() => {
    const wasConnected = prevConnectedRef.current;
    prevConnectedRef.current = pq.printer.connected;
    if (
      !debugMode &&
      !wasConnected &&
      pq.printer.connected &&
      (pq.printerModalOpen || (shell.topPanelOpen && shell.topPanelTab === 'monitor'))
    ) {
      handleMaskAllPanelsToCanvas();
    }
  }, [
    debugMode,
    pq.printer.connected,
    pq.printerModalOpen,
    shell.topPanelOpen,
    shell.topPanelTab,
    handleMaskAllPanelsToCanvas,
  ]);

  const hasPrintWork = pq.hasActiveJob || pq.queuedCount > 0;

  // While on Live Monitor, once active/queued print work becomes empty,
  // hide the panel and show the clean default canvas with all panels masked.
  useEffect(() => {
    const hadWork = hadPrintWorkRef.current;
    hadPrintWorkRef.current = hasPrintWork;
    if (
      !debugMode &&
      hadWork &&
      !hasPrintWork &&
      shell.topPanelOpen &&
      (shell.topPanelTab === 'monitor' || shell.topPanelTab === 'queue')
    ) {
      handleMaskAllPanelsToCanvas();
      shell.showToast('Print queue empty — back to canvas');
    }
  }, [
    debugMode,
    hasPrintWork,
    shell.topPanelOpen,
    shell.topPanelTab,
    handleMaskAllPanelsToCanvas,
    shell.showToast,
  ]);

  // Turn off crop/cutout/eraser overlays when switching selection
  useEffect(() => {
    shell.setCropMode(false);
    shell.setCutoutMode(false);
    shell.setEraserMode(false);
  }, [selectedId, shell.setCropMode, shell.setCutoutMode, shell.setEraserMode]);

  const handleRepeatJob = useCallback(
    (job: PrintJob) => {
      try {
        const loaded = JSON.parse(job.sceneJson) as LabelScene;
        history.setScene(loaded);
        history.pushHistory(loaded, 'Reload queued job');
        setReviewInitialMode(job.mode === 'divide' ? 'divide' : 'label');
        setReviewOpen(true);
      } catch {
        shell.showToast('Could not reload job scene');
      }
    },
    [history.setScene, history.pushHistory, shell.showToast]
  );

  const handleEditJob = useCallback(
    (job: PrintJob) => {
      try {
        const loaded = JSON.parse(job.sceneJson) as LabelScene;
        history.setScene(loaded);
        history.pushHistory(loaded, 'Edit job from queue');
        shell.setTopPanelOpen(false);
        shell.setTopPanelExpandedMobile(false);
        setReviewOpen(false);
        shell.showToast(`Loaded "${job.labelName}" for editing`);
      } catch {
        shell.showToast('Could not load job for editing');
      }
    },
    [history.setScene, history.pushHistory, shell.setTopPanelOpen, shell.setTopPanelExpandedMobile, shell.showToast]
  );

  const handleAbortAndEditJob = useCallback(
    async (id: string) => {
      const target = await pq.handleAbortAndEditJob(id);
      if (target) {
        handleEditJob(target);
      }
    },
    [pq.handleAbortAndEditJob, handleEditJob]
  );

  const handleOpenMonitorSubTab = useCallback(
    (subTab: 'overview' | 'link' | 'terminal' | 'queue') => {
      setReviewOpen(false);
      setMonitorSubTabReq((prev) => ({ subTab, seq: prev.seq + 1 }));
      shell.setTopPanelTab('monitor');
      shell.setTopPanelOpen(true);
    },
    [shell.setTopPanelTab, shell.setTopPanelOpen]
  );

  const handleSwitchToMonitor = useCallback(() => {
    handleOpenMonitorSubTab('overview');
  }, [handleOpenMonitorSubTab]);

  const handleLogJob = useMemo(
    () => pq.createJobLogger(history.scene),
    [pq.createJobLogger, history.scene]
  );

  const handleAddCurrentToQueue = useCallback(() => {
    const scene = history.scene;
    const rawW = Math.max(1, Math.round(scene.label.w * DOTS_PER_MM));
    const rawH = Math.max(1, Math.round(scene.label.h * DOTS_PER_MM));
    const widthDots = scene.borderless ? MAX_WIDTH_DOTS : Math.min(MAX_WIDTH_DOTS, rawW);
    const heightDots =
      rawW > 0 && widthDots !== rawW ? Math.max(1, Math.round(rawH * (widthDots / rawW))) : rawH;
    let thumbUrl: string | undefined;
    try {
      if (assets.inkCanvas && assets.inkCanvas.width > 0 && assets.inkCanvas.height > 0) {
        const t = document.createElement('canvas');
        const scale = Math.min(1, 160 / assets.inkCanvas.width, 120 / assets.inkCanvas.height);
        t.width = Math.max(1, Math.round(assets.inkCanvas.width * scale));
        t.height = Math.max(1, Math.round(assets.inkCanvas.height * scale));
        const ctx = t.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, t.width, t.height);
          ctx.drawImage(assets.inkCanvas, 0, 0, t.width, t.height);
          thumbUrl = t.toDataURL('image/png');
        }
      }
    } catch {
      thumbUrl = undefined;
    }
    const logger = pq.createJobLogger(scene);
    logger({
      copies: 1,
      widthDots,
      heightDots,
      mode: scene.nup?.enabled ? 'nup' : 'single',
      status: 'queued',
      dpi: Math.round(DOTS_PER_MM * 25.4),
      pages: 1,
      transport: pq.transportKind,
      dither: scene.dither,
      note: 'Queued while another print job was active',
      thumbUrl,
    });
    pq.appendLog('info', 'print', `Added ${scene.label.w}×${scene.label.h} mm to print queue`);
    shell.showToast('Added current label to print queue');
  }, [history.scene, assets.inkCanvas, pq.createJobLogger, pq.transportKind, pq.appendLog, shell.showToast]);

  const handleChangeDefaultDither = useCallback(
    (mode: DitherMode) => {
      setDefaultDither(mode);
      saveDefaultDither(mode);
      history.handleUpdateScene({ dither: mode }, 'Default dither model');
      shell.showToast(`Default dither set to ${mode}`);
    },
    [history.handleUpdateScene, shell.showToast]
  );

  const handleChangePreviewQuality = useCallback(
    (quality: PreviewQuality) => {
      setPreviewQuality(quality);
      savePreviewQuality(quality);
      shell.showToast(`Workspace preview quality: ${quality}`);
    },
    [shell.showToast]
  );

  const handleChangeDebugMode = useCallback(
    (enabled: boolean) => {
      setDebugMode(enabled);
      saveDebugMode(enabled);
      shell.showToast(
        enabled ? 'Debug Mode ON — all menus & states visible' : 'Debug Mode OFF'
      );
    },
    [shell.showToast]
  );

  const cli = useCliRunner({
    scene: history.scene,
    setScene: history.setScene,
    selectedId,
    printer: pq.printer,
    sheetPresets: actions.sheetPresets,
    serverAssetsCount: assets.serverAssets.length,
    unreferencedAssetCount: assets.unreferencedAssetCount,
    previewSeqRef: assets.previewSeqRef,
    setLogs: pq.setLogs,
    appendLog: pq.appendLog,
    setInspectorOpen: shell.setInspectorOpen,
    pollPrinter: pq.pollPrinter,
    handleUpdateScene: history.handleUpdateScene,
    handleTrimHeight: actions.handleTrimHeight,
    handleApplySheetPreset: actions.handleApplySheetPreset,
    handleSaveSheetPreset: actions.handleSaveSheetPreset,
    handleDeleteSheetPreset: actions.handleDeleteSheetPreset,
    handleOpenPrintReview: pq.handleOpenPrintReview,
    handleRunAssetGc: assets.handleRunAssetGc,
    refreshServerAssets: assets.refreshServerAssets,
    handleSelectElement: actions.handleSelectElement,
    handleChangeElement: actions.handleChangeElement,
    handleAddElement: actions.handleAddElement,
    handleDeleteElement: actions.handleDeleteElement,
    pushHistory: history.pushHistory,
  });

  useStudioShortcuts({
    selectedId,
    scene: history.scene,
    reviewOpen,
    setReviewOpen,
    printerModalOpen: pq.printerModalOpen,
    setPrinterModalOpen: pq.setPrinterModalOpen,
    leftRailTab: shell.leftRailTab,
    setLeftRailTab: shell.setLeftRailTab,
    cropMode: shell.cropMode,
    setCropMode: shell.setCropMode,
    cutoutMode: shell.cutoutMode,
    setCutoutMode: shell.setCutoutMode,
    eraserMode: shell.eraserMode,
    setEraserMode: shell.setEraserMode,
    topPanelOpen: shell.topPanelOpen,
    setTopPanelOpen: shell.setTopPanelOpen,
    setInspectorOpen: shell.setInspectorOpen,
    handleToggleDevicePanel: shell.handleToggleDevicePanel,
    handleUndo: history.handleUndo,
    handleRedo: history.handleRedo,
    handleCopyElement: actions.handleCopyElement,
    handlePasteElements: actions.handlePasteElements,
    handleDuplicateElement: actions.handleDuplicateElement,
    handleDeleteElement: actions.handleDeleteElement,
    handleChangeElement: actions.handleChangeElement,
  });

  const renderAddPaletteContent = (isSheet: boolean) => (
    <AddPalette
      isSheet={isSheet}
      onAddElement={(kind) => {
        actions.handleAddElement(kind);
        shell.setLeftRailTab(null);
      }}
      onUploadImage={(file) => {
        void assets.handleUploadImage(file);
        shell.setLeftRailTab(null);
      }}
      onUploadSvgFile={(file) => {
        void assets.handleUploadSvgFile(file);
        shell.setLeftRailTab(null);
      }}
      onUploadMarkdownFile={(file) => {
        void assets.handleUploadMarkdownFile(file);
        shell.setLeftRailTab(null);
      }}
      onInsertSamplePhoto={() => {
        assets.handleInsertSamplePhoto();
        shell.setLeftRailTab(null);
      }}
      onClose={() => shell.setLeftRailTab(null)}
    />
  );

  const renderSnippetsContent = (isSheet: boolean) => (
    <SnippetsPanel
      isSheet={isSheet}
      snippets={actions.snippets}
      hasSelection={Boolean(selectedId)}
      onCopySelected={() => {
        if (selectedId) void actions.handleCopyElement(selectedId);
      }}
      onPasteClipboard={() => void actions.handlePasteElements()}
      onInsertSnippet={(s) => {
        actions.handleInsertSnippet(s);
        if (isSheet) shell.setLeftRailTab(null);
      }}
      onDeleteSnippet={actions.handleDeleteSnippet}
      onClose={() => shell.setLeftRailTab(null)}
    />
  );

  const renderCatalogueContent = (isSheet: boolean) => (
    <CataloguePanel
      onInsertImage={(src, name) => {
        void assets.handleCatalogueInsert(src, name);
        if (isSheet) shell.setLeftRailTab(null);
      }}
      onToast={shell.showToast}
    />
  );

  const renderInspectorContent = (isSheet: boolean) => (
    <InspectorPanel
      isSheet={isSheet}
      scene={history.scene}
      selectedElement={actions.selectedElement}
      activeTab={shell.inspectorTab}
      onActiveTabChange={shell.setInspectorTab}
      onSelectElement={actions.handleSelectElement}
      serialNumber={pq.printer.serial}
      histogram={assets.selectedHistogram}
      elementWarnings={actions.selectedElement ? assets.elementWarnings[actions.selectedElement.id] || [] : []}
      missingAssets={missingAssets}
      serverAssets={assets.serverAssets}
      serverFonts={assets.serverFonts}
      unreferencedAssetCount={assets.unreferencedAssetCount}
      onRunAssetGc={() => void assets.handleRunAssetGc()}
      imageToolTab={shell.imageToolTab}
      cropMode={shell.cropMode}
      cutoutMode={shell.cutoutMode}
      eraserMode={shell.eraserMode}
      eraserSizePx={shell.eraserSizePx}
      eraserRestore={shell.eraserRestore}
      onImageToolTabChange={shell.setImageToolTab}
      onChangeElement={actions.handleChangeElement}
      onDuplicateElement={actions.handleDuplicateElement}
      onDeleteElement={actions.handleDeleteElement}
      onReorderElement={actions.handleReorderElement}
      onCenterElement={actions.handleCenterElement}
      onSaveSnippet={actions.handleSaveSnippet}
      onCopyElement={actions.handleCopyElement}
      onToggleCrop={(v) => {
        shell.setCropMode(v);
        if (v) {
          shell.setCutoutMode(false);
          shell.setEraserMode(false);
          if (isSheet) shell.setBottomOpen(false);
        }
      }}
      onToggleCutout={(v) => {
        shell.setCutoutMode(v);
        if (v) {
          shell.setCropMode(false);
          shell.setEraserMode(false);
          if (isSheet) shell.setBottomOpen(false);
        }
      }}
      onToggleEraser={(v) => {
        shell.setEraserMode(v);
        if (v) {
          shell.setCropMode(false);
          shell.setCutoutMode(false);
          if (isSheet) shell.setBottomOpen(false);
        }
      }}
      onChangeEraserSize={shell.setEraserSizePx}
      onChangeEraserRestore={shell.setEraserRestore}
      onPromoteOverlayToText={actions.handlePromoteOverlayToText}
      onReplaceImage={(id, file) => void assets.handleReplaceImage(id, file)}
      onUploadFont={assets.handleUploadFontFile}
      onCollapse={() => shell.setInspectorOpen(false)}
      pinned={shell.inspectorPinned}
      onTogglePin={() => shell.setInspectorPinned((v) => !v)}
      lockDrag={shell.lockDrag}
      onToggleLockDrag={() =>
        shell.setLockDrag((l) => {
          const next = !l;
          shell.showToast(next ? 'All positions locked — tap to select' : 'Positions unlocked');
          return next;
        })
      }
      onToast={shell.showToast}
    />
  );

  return (
    <div className="h-dvh w-screen flex flex-col overflow-hidden bg-[#111214] text-[#eceef2]">
      {/* 1. DEC-26 FINAL TOPBAR */}
      <StudioTopBar
        printer={pq.printer}
        terminalHasAlert={pq.terminalHasAlert}
        queuedCount={pq.queuedCount}
        printInProgress={pq.printInProgress}
        cancellingPrint={pq.cancellingPrint}
        hasActiveJob={pq.hasActiveJob}
        activeJobPaused={pq.activeJobPaused}
        debugMode={debugMode}
        deviceName={pq.bleDeviceName || pq.printer.model}
        topPanelOpen={shell.topPanelOpen}
        topPanelTab={shell.topPanelTab}
        leftRailTab={shell.leftRailTab}
        clipboardCount={shell.clipboardCount}
        hasSelection={Boolean(selectedId)}
        showGrid={shell.showGrid}
        lockDrag={shell.lockDrag}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        historyCount={history.historyNodes.length}
        zoom={shell.zoom}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        fitLock={shell.fitLock}
        onUndo={history.handleUndo}
        onRedo={history.handleRedo}
        onZoomIn={() => shell.zoomUtilityTo(shell.zoom * ZOOM_STEP_FACTOR)}
        onZoomOut={() => shell.zoomUtilityTo(shell.zoom / ZOOM_STEP_FACTOR)}
        onFitToView={() => shell.fitToView()}
        onFitToScreen={() => shell.fitZoomToStage()}
        onToggleFitLock={() =>
          shell.setFitLock((prev) => {
            const next = !prev;
            shell.showToast(next ? 'Fit locked to view space' : 'Fit lock released');
            return next;
          })
        }
        onOpenPrinterModal={() => pq.setPrinterModalOpen(true)}
        onToggleDevicePanel={shell.handleToggleDevicePanel}
        onOpenMonitorSubTab={handleOpenMonitorSubTab}
        onCloseTopOrToggleInspector={() => {
          if (shell.topPanelOpen) {
            shell.setTopPanelOpen(false);
            shell.setTopPanelExpandedMobile(false);
          } else {
            shell.setInspectorOpen((v) => !v);
          }
        }}
        onPrintAction={() => pq.handleOpenPrintReview('label')}
        onAbortPrint={() => {
          if (pq.activeJob) {
            void pq.handleAbortJob(pq.activeJob.id);
          } else {
            void pq.handleCancelPrint();
          }
        }}
        onPauseResumeActiveJob={() => {
          if (pq.activeJob) pq.handlePauseResumeJob(pq.activeJob.id);
        }}
        onAddToQueue={handleAddCurrentToQueue}
        onToggleLeftRailTab={(tab) => {
          if (tab === 'snippets') {
            shell.setClipboardCount(getClipboardElementCount());
          }
          shell.setLeftRailTab((cur) => (cur === tab ? null : tab));
        }}
        onCopySelected={() => selectedId && actions.handleCopyElement(selectedId)}
        onPaste={actions.handlePasteElements}
        onToggleGrid={() => shell.setShowGrid((g) => !g)}
        onToggleLockDrag={() => {
          shell.setLockDrag((l) => !l);
          shell.showToast(shell.lockDrag ? 'Drag unlocked' : 'Drag locked');
        }}
      />

      {/* DEVICE TOP PANEL (History | Queue | Terminal) */}
      <TopPanel
        open={shell.topPanelOpen}
        activeTab={shell.topPanelTab}
        requestedMonitorSubTab={monitorSubTabReq.subTab}
        requestedMonitorSubTabSeq={monitorSubTabReq.seq}
        height={shell.topPanelHeight}
        expandedMobile={shell.topPanelExpandedMobile}
        logs={pq.logs}
        telemetry={pq.packetTelemetry}
        cliHistory={cli.cliHistory}
        historyNodes={history.historyNodes}
        activeHistoryId={history.activeHistoryId}
        jobs={pq.jobs}
        terminalAlert={pq.terminalHasAlert}
        onTabChange={shell.setTopPanelTab}
        onResize={shell.setTopPanelHeight}
        onToggleExpandMobile={() => shell.setTopPanelExpandedMobile((v) => !v)}
        onClose={() => {
          shell.setTopPanelOpen(false);
          shell.setTopPanelExpandedMobile(false);
        }}
        onClearLogs={() => pq.setLogs([])}
        onRunCommand={(cmd) => void cli.handleRunCliCommand(cmd)}
        onRestoreHistoryNode={history.restoreHistoryNode}
        onRepeatJob={handleRepeatJob}
        onEditJob={handleEditJob}
        onDeleteJob={pq.handleDeleteJob}
        onClearJobs={pq.handleClearJobs}
        printer={pq.printer}
        transportKind={pq.transportKind}
        webBleSupported={printerClient.isWebBleSupported()}
        webBleConnected={printerClient.isWebBleConnected()}
        blePhase={pq.blePhase}
        bleDetail={pq.bleDetail}
        bleError={pq.bleError}
        bleDeviceName={pq.bleDeviceName}
        rememberedBleDevices={pq.rememberedBleDevices}
        rollTracker={actions.rollTracker}
        activeJob={pq.activeJob}
        activeJobElapsedSec={pq.activeJobElapsedSec}
        hasActiveJob={pq.hasActiveJob}
        activeJobPaused={pq.activeJobPaused}
        onPauseResumeJob={pq.handlePauseResumeJob}
        onAbortJob={(id) => void pq.handleAbortJob(id)}
        onAbortAndEditJob={(id) => void handleAbortAndEditJob(id)}
        onDismissActiveJob={pq.handleDismissActiveJob}
        onSaveBridgeUrl={pq.handleSaveBridgeUrl}
        onSaveThreshold={pq.handleSaveThreshold}
        onPollNow={() => pq.pollPrinter()}
        onConnectWebBle={(acceptAll) => void pq.handleConnectWebBle(acceptAll)}
        onReconnectWebBle={(deviceId) => void pq.handleReconnectWebBle(deviceId)}
        onDisconnectWebBle={() => void pq.handleDisconnectWebBle()}
        onForgetWebBle={(deviceId) => void pq.handleForgetWebBle(deviceId)}
        onUseWebBle={pq.handleUseWebBle}
        onUseBridge={pq.handleUseBridge}
        rollFeedState={pq.rollFeedState}
        onFeedRoll={(direction, mm) => void pq.handleFeedRoll(direction, mm)}
        onStopFeed={pq.handleStopFeed}
        defaultDither={defaultDither}
        sceneDither={history.scene.dither}
        previewQuality={previewQuality}
        debugMode={debugMode}
        serverAssets={assets.serverAssets}
        unreferencedAssetCount={assets.unreferencedAssetCount}
        onChangeDefaultDither={handleChangeDefaultDither}
        onChangePreviewQuality={handleChangePreviewQuality}
        onChangeDebugMode={handleChangeDebugMode}
        onUploadFont={assets.handleUploadFontFile}
        onUploadImage={assets.handleUploadImage}
        onRunAssetGc={() => void assets.handleRunAssetGc()}
        onToast={shell.showToast}
      />

      {/* MAIN WORKBENCH */}
      <div className="flex-1 min-h-0 flex relative">
        <LeftFlyoutHost
          activeTab={shell.leftRailTab}
          onClose={() => shell.setLeftRailTab(null)}
          renderAddPalette={renderAddPaletteContent}
          renderCatalogue={renderCatalogueContent}
          renderSnippets={renderSnippetsContent}
        />

        {/* CENTER COLUMN: Canvas Stage + Mobile Bottom Sheet */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#111214]">
          <div className="relative flex-1 min-h-0 flex">
            <LabelStage
              stageRef={shell.stageRef}
              scene={history.scene}
              zoom={shell.zoom}
              pan={shell.pan}
              pxPerMm={SCREEN_PX_PER_MM}
              showGrid={shell.showGrid}
              lockDrag={shell.lockDrag}
              selectedId={selectedId}
              inkCanvas={assets.inkCanvas}
              cropMode={shell.cropMode}
              cutoutMode={shell.cutoutMode}
              eraserMode={shell.eraserMode}
              eraserSizePx={shell.eraserSizePx}
              eraserRestore={shell.eraserRestore}
              onZoomPanChange={shell.handleZoomPanChange}
              onFitView={shell.fitZoomToStage}
              onSelect={actions.handleSelectElement}
              onChangeElement={actions.handleChangeElement}
              onDuplicateElement={actions.handleDuplicateElement}
              onDuplicateAtPosition={actions.handleDuplicateAtPosition}
              onDeleteElement={actions.handleDeleteElement}
              onReorderElement={actions.handleReorderElement}
              onCenterElement={actions.handleCenterElement}
              onSaveSnippet={actions.handleSaveSnippet}
              onCopyElement={actions.handleCopyElement}
              onToggleCrop={(v) => {
                shell.setCropMode(v);
                if (v) {
                  shell.setCutoutMode(false);
                  shell.setEraserMode(false);
                }
              }}
              onToggleCutout={(v) => {
                shell.setCutoutMode(v);
                if (v) {
                  shell.setCropMode(false);
                  shell.setEraserMode(false);
                  shell.setImageToolTab('cutout');
                }
              }}
              onToggleEraser={(v) => {
                shell.setEraserMode(v);
                if (v) {
                  shell.setCropMode(false);
                  shell.setCutoutMode(false);
                }
              }}
              onExitNup={() =>
                history.handleUpdateScene({ nup: { ...history.scene.nup, enabled: false } }, 'Exit N-up')
              }
              onOpenMobileInspector={() => {
                shell.setInspectorTab('inspector');
                shell.setBottomOpen(true);
              }}
              onOpenInspector={(id) => {
                actions.handleSelectElement(id);
                shell.setInspectorTab('inspector');
                if (window.innerWidth < NARROW_BREAKPOINT_PX) {
                  shell.setBottomOpen(true);
                } else {
                  shell.setInspectorOpen(true);
                }
              }}
            />

            <FloatingBottomDock
              visible={
                shell.isNarrowViewport
                  ? !shell.bottomOpen
                  : !(
                      shell.inspectorOpen &&
                      (Boolean(actions.selectedElement) ||
                        shell.inspectorPinned ||
                        shell.inspectorTab === 'layers')
                    )
              }
              hasSelection={Boolean(actions.selectedElement)}
              onOpenInspector={() => {
                shell.setInspectorTab('inspector');
                if (shell.isNarrowViewport) shell.setBottomOpen(true);
                else shell.setInspectorOpen(true);
              }}
              onOpenLayers={() => {
                shell.setInspectorTab('layers');
                if (shell.isNarrowViewport) shell.setBottomOpen(true);
                else shell.setInspectorOpen(true);
              }}
            />
          </div>

          {/* 4. MOBILE BOTTOM SHEET (Inspector | Layers) */}
          <BottomPanel
            open={shell.bottomOpen}
            activeTab={shell.inspectorTab}
            elementCount={history.scene.elements.length}
            height={shell.bottomHeight}
            expandedMobile={shell.bottomExpandedMobile}
            hasSelection={Boolean(actions.selectedElement)}
            renderContent={() => renderInspectorContent(true)}
            onTabChange={shell.setInspectorTab}
            onResize={shell.setBottomHeight}
            onToggleExpandMobile={() => shell.setBottomExpandedMobile((v) => !v)}
            onClose={() => {
              shell.setBottomOpen(false);
              shell.setBottomExpandedMobile(false);
            }}
          />
        </main>

        {/* 3. CONTEXTUAL RIGHT PANEL (Inspector | Layers, Desktop ≥ 900px) */}
        {(actions.selectedElement || shell.inspectorPinned || shell.inspectorTab === 'layers') &&
          shell.inspectorOpen && (
            <div className="hidden min-[900px]:flex z-10">{renderInspectorContent(false)}</div>
          )}
      </div>

      {/* FR-7 Print Review Modal */}
      <PrintReviewModal
        open={reviewOpen}
        scene={history.scene}
        printer={pq.printer}
        initialMode={reviewInitialMode}
        rollTracker={actions.rollTracker}
        sheetPresets={actions.sheetPresets}
        headWidths={pq.headWidths}
        onUpdateScene={history.handleUpdateScene}
        onTrimHeight={() => void actions.handleTrimHeight()}
        onApplySheetPreset={actions.handleApplySheetPreset}
        onSaveSheetPreset={actions.handleSaveSheetPreset}
        onDeleteSheetPreset={actions.handleDeleteSheetPreset}
        onSelectRollPreset={actions.handleSelectRollPreset}
        onToggleRollResetOnApply={actions.handleToggleRollResetOnApply}
        onManualResetRoll={actions.handleManualResetRoll}
        onChangeRollTotalLengthM={actions.handleChangeRollTotalLengthM}
        onConsumeRollLength={actions.handleConsumeRollLength}
        onClose={() => setReviewOpen(false)}
        onUpdateQuality={(patch) => history.handleUpdateScene(patch)}
        onLogJob={handleLogJob}
        onUpdateJobStatus={pq.updateJobStatus}
        onSwitchToMonitor={handleSwitchToMonitor}
        onLog={pq.appendLog}
        onTelemetry={pq.setPacketTelemetry}
        onToast={shell.showToast}
      />

      {/* FR-15 Printer Bridge Info Modal */}
      <PrinterInfoModal
        open={pq.printerModalOpen}
        status={pq.printer}
        onClose={() => pq.setPrinterModalOpen(false)}
        onSaveBridgeUrl={pq.handleSaveBridgeUrl}
        onSaveThreshold={pq.handleSaveThreshold}
        onPollNow={() => pq.pollPrinter()}
        transportKind={pq.transportKind}
        webBleSupported={printerClient.isWebBleSupported()}
        webBleConnected={printerClient.isWebBleConnected()}
        blePhase={pq.blePhase}
        bleDetail={pq.bleDetail}
        bleError={pq.bleError}
        bleDeviceName={pq.bleDeviceName}
        rememberedBleDevices={pq.rememberedBleDevices}
        onConnectWebBle={(acceptAll) => void pq.handleConnectWebBle(acceptAll)}
        onReconnectWebBle={(deviceId) => void pq.handleReconnectWebBle(deviceId)}
        onDisconnectWebBle={() => void pq.handleDisconnectWebBle()}
        onForgetWebBle={(deviceId) => void pq.handleForgetWebBle(deviceId)}
        onUseWebBle={pq.handleUseWebBle}
        onUseBridge={pq.handleUseBridge}
        onOpenSettings={() => {
          shell.setTopPanelTab('settings');
          shell.setTopPanelOpen(true);
        }}
      />

      <StudioToast message={shell.toastMsg} />
    </div>
  );
}
