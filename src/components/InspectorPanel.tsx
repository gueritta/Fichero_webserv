import React, { useState } from 'react';
import {
  AlertTriangle,
  Layers,
  PanelRightClose,
  Pin,
  PinOff,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  FontRef,
  ImageElement,
  ImageToolTab,
  InspectorMode,
  InspectorTab,
  LabelScene,
  MissingAssetFlag,
  SceneElement,
  ServerAssetRecord,
  TextElement,
} from '../types/studio';
import { createDefaultElementDecoration, type ElementDecoration } from '../markdown/types';
import { FIT_WIDTH_MARGIN_MM } from '../constants/studioConfig';
import {
  buildDecorationPatch,
  loadDecorationClipboard,
  resolveElementBoxDecoration,
} from '../utils/elementDecoration';
import { InspectorLayersTab, LockPositionsToggle } from './inspector/InspectorLayersTab';
import { MultiSelectionView } from './inspector/MultiSelectionView';
import { SheetEmptyState } from './inspector/SheetEmptyState';
import { ElementActionHeader } from './inspector/ElementActionHeader';
import { DitheringSection } from './inspector/DitheringSection';
import { ContentDataSection } from './inspector/ContentDataSection';
import { GeometrySection } from './inspector/GeometrySection';
import { SurfaceSection } from './inspector/SurfaceSection';
import { ThermalOutputSection } from './inspector/ThermalOutputSection';

export interface InspectorPanelProps {
  scene: LabelScene;
  selectedElement: SceneElement | null;
  /** Optional multi-selection list for shared/mixed-state editing. */
  selectedElements?: SceneElement[];
  inspectorMode?: InspectorMode;
  onInspectorModeChange?: (mode: InspectorMode) => void;
  activeTab?: InspectorTab;
  onActiveTabChange?: (tab: InspectorTab) => void;
  onSelectElement: (id: string | null) => void;
  serialNumber: string | null;
  histogram?: number[];
  elementWarnings?: string[];
  missingAssets?: MissingAssetFlag[];
  serverAssets?: ServerAssetRecord[];
  serverFonts?: ServerAssetRecord[];
  unreferencedAssetCount?: number;
  onRunAssetGc?: () => void;
  imageToolTab: ImageToolTab;
  cropMode: boolean;
  cutoutMode: boolean;
  eraserMode: boolean;
  eraserSizePx: number;
  eraserRestore: boolean;
  onImageToolTabChange: (tab: ImageToolTab) => void;
  onUpdateScene?: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  onTrimHeight?: () => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onReorderElement: (id: string, dir: 'front' | 'back') => void;
  onCenterElement: (id: string, axis: 'h' | 'v') => void;
  onSaveSnippet: (id: string) => void;
  onCopyElement: (id: string) => void;
  onToggleCrop: (v: boolean) => void;
  onToggleCutout: (v: boolean) => void;
  onToggleEraser: (v: boolean) => void;
  onChangeEraserSize: (v: number) => void;
  onChangeEraserRestore: (v: boolean) => void;
  onPromoteOverlayToText: (imgEl: ImageElement) => void;
  onReplaceImage: (id: string, file: File) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onCollapse?: () => void;
  pinned?: boolean;
  onTogglePin?: () => void;
  lockDrag?: boolean;
  onToggleLockDrag?: () => void;
  onToast: (msg: string) => void;
  isSheet?: boolean;
}

type CanonicalSection = 'dithering' | 'content' | 'geometry' | 'surface' | 'thermal';

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  scene,
  selectedElement: el,
  selectedElements,
  activeTab = 'inspector',
  onActiveTabChange,
  onSelectElement,
  serialNumber,
  histogram,
  elementWarnings = [],
  missingAssets = [],
  serverFonts = [],
  imageToolTab,
  cropMode,
  cutoutMode,
  eraserMode,
  eraserSizePx,
  eraserRestore,
  onImageToolTabChange,
  onChangeElement,
  onDuplicateElement,
  onDeleteElement,
  onReorderElement,
  onCenterElement,
  onSaveSnippet,
  onCopyElement,
  onToggleCrop,
  onToggleCutout,
  onToggleEraser,
  onChangeEraserSize,
  onChangeEraserRestore,
  onPromoteOverlayToText,
  onReplaceImage,
  onUploadFont,
  onCollapse,
  pinned = false,
  onTogglePin,
  lockDrag = false,
  onToggleLockDrag,
  onToast,
  isSheet = false,
}) => {
  const [openSections, setOpenSections] = useState<Record<CanonicalSection, boolean>>({
    dithering: true,
    content: true,
    geometry: true,
    surface: false,
    thermal: false,
  });
  const [hasClipboardStyle, setHasClipboardStyle] = useState<boolean>(() =>
    Boolean(loadDecorationClipboard())
  );

  const toggleSection = (sec: CanonicalSection) => {
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }));
  };

  const asideCls = isSheet
    ? 'w-full flex-1 bg-[#17181c] flex flex-col overflow-y-auto'
    : 'w-[336px] shrink-0 border-l border-[#292c34] bg-[#17181c] flex flex-col overflow-y-auto';

  const renderDesktopMenuBar = () =>
    !isSheet ? (
      <div className="border-b border-[#292c34] bg-[#141519] shrink-0">
        <div className="px-2.5 py-2 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0e0f12] border border-[#262932] min-w-0">
            <button
              type="button"
              onClick={() => onActiveTabChange?.('inspector')}
              className={`min-h-[34px] px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'inspector' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Inspector</span>
            </button>
            <button
              type="button"
              onClick={() => onActiveTabChange?.('layers')}
              className={`min-h-[34px] px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'layers' ? 'bg-[#262932] text-white' : 'text-[#8e96a6] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Layers</span>
              <span className="font-mono text-[10.5px] text-[#7f8796]">({scene.elements.length})</span>
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onTogglePin && (
              <button
                type="button"
                onClick={onTogglePin}
                title={
                  pinned
                    ? 'Unpin inspector (auto-close on deselect)'
                    : 'Pin inspector open when deselecting'
                }
                className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center transition-colors ${
                  pinned
                    ? 'text-[#e85d2a] bg-[#e85d2a]/15'
                    : 'text-[#98a0ae] hover:text-white hover:bg-[#262932]'
                }`}
                aria-label={pinned ? 'Unpin inspector' : 'Pin inspector'}
              >
                {pinned ? <Pin className="w-4 h-4" /> : <PinOff className="w-4 h-4" />}
              </button>
            )}
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title="Collapse inspector (I or Ctrl+\)"
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]"
                aria-label="Collapse inspector"
              >
                <PanelRightClose className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>
        </div>
        {onToggleLockDrag && (
          <div className="px-2.5 pb-2">
            <LockPositionsToggle lockDrag={lockDrag} onToggleLockDrag={onToggleLockDrag} />
          </div>
        )}
      </div>
    ) : null;

  if (activeTab === 'layers') {
    return (
      <aside className={asideCls}>
        {renderDesktopMenuBar()}
        <InspectorLayersTab
          elements={scene.elements}
          selectedId={el?.id ?? null}
          isSheet={isSheet}
          lockDrag={lockDrag}
          onToggleLockDrag={onToggleLockDrag}
          onSelectElement={onSelectElement}
          onReorderElement={onReorderElement}
          onChangeElement={onChangeElement}
          onDuplicateElement={onDuplicateElement}
          onDeleteElement={onDeleteElement}
        />
      </aside>
    );
  }

  if (selectedElements && selectedElements.length > 1) {
    return (
      <aside className={asideCls}>
        {renderDesktopMenuBar()}
        <MultiSelectionView
          elements={selectedElements}
          onChangeElement={onChangeElement}
          onCenterElement={onCenterElement}
          onDeleteElement={onDeleteElement}
        />
      </aside>
    );
  }

  if (!el) {
    if (!isSheet && pinned) {
      return (
        <aside className={asideCls}>
          {renderDesktopMenuBar()}
          <SheetEmptyState scene={scene} />
        </aside>
      );
    }
    return null;
  }

  const elMissing = missingAssets.filter((m) => m.elementId === el.id);
  const currentDeco = resolveElementBoxDecoration(el);

  const handleDecorationChange = (nextDeco: ElementDecoration, commit = false) => {
    onChangeElement(el.id, buildDecorationPatch(el, nextDeco), commit, 'Update decorations');
  };

  const handleResetElement = () => {
    const cleanDeco = createDefaultElementDecoration();
    const patch: Partial<SceneElement> = {
      angle: 0,
      opacity: 1,
      invert: false,
      decoration: cleanDeco,
      cutFeedHint: 'none',
    };
    if (el.type === 'text' || el.type === 'counter') {
      (patch as Partial<TextElement>).border = false;
      (patch as Partial<TextElement>).padding = 0;
    }
    onChangeElement(el.id, patch, true, 'Reset element');
    onToast('Reset element transform & decorations');
  };

  const handleFitWidth = () => {
    if (el.type === 'ruler') {
      onChangeElement(
        el.id,
        { x: 0, w: scene.label.w, matchMediaWidth: true },
        true,
        'Match sheet width'
      );
      return;
    }
    onChangeElement(
      el.id,
      {
        x: FIT_WIDTH_MARGIN_MM,
        w: Math.max(4, Math.round((scene.label.w - FIT_WIDTH_MARGIN_MM * 2) * 10) / 10),
      },
      true,
      'Fit width'
    );
  };

  const decoActiveCount = [
    currentDeco.invert,
    currentDeco.background.enabled,
    currentDeco.border.enabled,
    currentDeco.barLeft.enabled,
    currentDeco.barRight.enabled,
    currentDeco.barBefore.enabled,
    currentDeco.barAfter.enabled,
  ].filter(Boolean).length;

  return (
    <aside className={asideCls}>
      {renderDesktopMenuBar()}

      <ElementActionHeader
        el={el}
        currentDeco={currentDeco}
        onChangeElement={onChangeElement}
        onDecorationChange={handleDecorationChange}
        onDuplicateElement={onDuplicateElement}
        onCenterElement={onCenterElement}
        onSaveSnippet={onSaveSnippet}
        onCopyElement={onCopyElement}
        onDeleteElement={onDeleteElement}
        onFitWidth={handleFitWidth}
        onResetElement={handleResetElement}
      />

      <div className="p-3 space-y-2.5">
        {elMissing.length > 0 && (
          <div className="p-2.5 rounded-lg bg-[#2a1c1c] border border-red-500/50 space-y-2">
            <div className="flex items-start gap-1.5 text-[11px] text-red-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>
                Referenced {elMissing.map((m) => m.kind).join(', ')} asset is missing on the server.
                {el.type === 'image' ? ' Showing placeholder.' : ' Using fallback font.'}
              </span>
            </div>
            {el.type === 'image' && (
              <label className="w-full py-1.5 px-2.5 rounded bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Relink / Replace image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onReplaceImage(el.id, f);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
        )}

        {elementWarnings.length > 0 && (
          <div className="p-2 rounded bg-[#2a2216] border border-amber-500/40 text-[10px] text-amber-300 space-y-0.5">
            {elementWarnings.map((w, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {el.type === 'image' && (
          <DitheringSection
            el={el as ImageElement}
            scene={scene}
            open={openSections.dithering}
            onToggle={() => toggleSection('dithering')}
            onChangeElement={onChangeElement}
          />
        )}

        <ContentDataSection
          el={el}
          scene={scene}
          open={openSections.content}
          onToggle={() => toggleSection('content')}
          serialNumber={serialNumber}
          histogram={histogram}
          serverFonts={serverFonts}
          imageToolTab={imageToolTab}
          cropMode={cropMode}
          cutoutMode={cutoutMode}
          eraserMode={eraserMode}
          eraserSizePx={eraserSizePx}
          eraserRestore={eraserRestore}
          onImageToolTabChange={onImageToolTabChange}
          onChangeElement={onChangeElement}
          onToggleCrop={onToggleCrop}
          onToggleCutout={onToggleCutout}
          onToggleEraser={onToggleEraser}
          onChangeEraserSize={onChangeEraserSize}
          onChangeEraserRestore={onChangeEraserRestore}
          onPromoteOverlayToText={onPromoteOverlayToText}
          onReplaceImage={onReplaceImage}
          onUploadFont={onUploadFont}
          onToast={onToast}
        />

        <GeometrySection
          el={el}
          labelWidthMm={scene.label.w}
          open={openSections.geometry}
          onToggle={() => toggleSection('geometry')}
          onChangeElement={onChangeElement}
          onReorderElement={onReorderElement}
        />

        <SurfaceSection
          el={el}
          currentDeco={currentDeco}
          decoActiveCount={decoActiveCount}
          hasClipboardStyle={hasClipboardStyle}
          open={openSections.surface}
          onToggle={() => toggleSection('surface')}
          onChangeElement={onChangeElement}
          onDecorationChange={handleDecorationChange}
          onClipboardStyleChange={setHasClipboardStyle}
          onToast={onToast}
        />

        <ThermalOutputSection
          el={el}
          scene={scene}
          open={openSections.thermal}
          onToggle={() => toggleSection('thermal')}
          onChangeElement={onChangeElement}
        />
      </div>
    </aside>
  );
};
