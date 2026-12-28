import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpToLine,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Contrast,
  Copy,
  Crop,
  Eraser,
  Eye,
  EyeOff,
  Grid2x2,
  Layers,
  Lock,
  Maximize2,
  PanelRightClose,
  Pin,
  PinOff,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  BarcodeElement,
  BarcodeFormat,
  CounterElement,
  CutFeedHint,
  FontRef,
  ImageDivideConfig,
  ImageElement,
  ImageFilterPreset,
  ImageToolTab,
  InspectorMode,
  InspectorTab,
  LabelScene,
  MarkdownElement,
  MissingAssetFlag,
  SceneElement,
  ServerAssetRecord,
  ShapeDash,
  ShapeElement,
  SvgElement,
  TextAlign,
  TextElement,
  VerticalAlign,
} from '../types/studio';
import { DOTS_PER_MM, MAX_WIDTH_MM, MM_TO_PT } from '../types/studio';
import { computeDivideLayout, resolveCounterText } from '../engine/thermalEngine';
import { DEFAULT_CURVE } from '../engine/curveMath';
import { createDefaultElementDecoration, type ElementDecoration } from '../markdown/types';
import { DecorationControls } from '../markdown/DecorationControls';
import { CurvesEditor } from './CurvesEditor';
import { MarkdownElementInspector } from './MarkdownElementInspector';
import { SvgElementInspector } from './SvgElementInspector';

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
  onToggleEraser: (v: boolean) => void;
  onChangeEraserSize: (v: number) => void;
  onChangeEraserRestore: (v: boolean) => void;
  onPromoteOverlayToText: (imgEl: ImageElement) => void;
  onReplaceImage: (id: string, file: File) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onOpenDivideSheet: () => void;
  onCollapse?: () => void;
  pinned?: boolean;
  onTogglePin?: () => void;
  lockDrag?: boolean;
  onToggleLockDrag?: () => void;
  onToast: (msg: string) => void;
  isSheet?: boolean;
}

type CanonicalSection = 'content' | 'geometry' | 'surface' | 'thermal';

const BUILTIN_FONTS = [
  'Plus Jakarta Sans',
  'Helvetica',
  'IBM Plex Mono',
  'Georgia',
  'Courier New',
  'Arial Black',
];

const BARCODE_FORMATS: BarcodeFormat[] = ['code128', 'code39', 'ean13', 'ean8', 'upca', 'itf', 'qr'];
const SHAPE_DASH_OPTIONS: ShapeDash[] = ['solid', 'dashed', 'dotted', 'dashdot', 'none'];
const STYLE_CLIPBOARD_KEY = 'fichero_deco_clipboard_v1';

/** Resolve a complete ElementDecoration from any SceneElement (migrating legacy fields smoothly). */
function resolveElementBoxDecoration(el: SceneElement): ElementDecoration {
  if (el.decoration) {
    return createDefaultElementDecoration(el.decoration);
  }
  const hasBorder = (el.type === 'text' || el.type === 'counter') && Boolean(el.border);
  const bWidthMm = (el.type === 'text' || el.type === 'counter') ? (el.borderWidth ?? 0.25) : 0;
  const bRadMm = (el.type === 'text' || el.type === 'counter') ? (el.borderRadius ?? 0) : 0;
  const padMm = (el.type === 'text' || el.type === 'counter') ? (el.padding ?? 0) : 0;
  return createDefaultElementDecoration({
    invert: Boolean(el.invert),
    paddingMm: { top: padMm, right: padMm, bottom: padMm, left: padMm },
    marginMm: { top: 0, bottom: 0 },
    border: {
      enabled: hasBorder,
      widthDots: Math.max(1, Math.min(12, Math.round(bWidthMm * DOTS_PER_MM * 0.25) || 2)),
      style: 'solid',
      dash: [4, 2],
      grey: 100,
      offsetDots: 0,
      cap: 'flat',
      cornerStyle: bRadMm > 0 ? 'rounded' : 'square',
      radiusDots: Math.round(bRadMm * DOTS_PER_MM * 0.25),
      sides: { top: true, right: true, bottom: true, left: true },
    },
  });
}

function saveDecorationClipboard(deco: ElementDecoration): void {
  try {
    sessionStorage.setItem(STYLE_CLIPBOARD_KEY, JSON.stringify(deco));
  } catch {
    // ignore storage errors
  }
}

function loadDecorationClipboard(): ElementDecoration | null {
  try {
    const raw = sessionStorage.getItem(STYLE_CLIPBOARD_KEY);
    return raw ? createDefaultElementDecoration(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

const SectionAccordion: React.FC<{
  title: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, badge, open, onToggle, children }) => (
  <section className="rounded-lg border border-[#272a33] bg-[#16181d] overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full min-h-[42px] px-3 py-2.5 flex items-center justify-between gap-2 text-left bg-[#1a1c22] hover:bg-[#21242c] transition-colors"
    >
      <span className="flex items-center gap-2 text-[12px] font-semibold text-[#eceef2] min-w-0">
        {open ? (
          <ChevronDown className="w-4 h-4 text-[#e85d2a] shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-[#6c7484] shrink-0" />
        )}
        <span className="truncate">{title}</span>
      </span>
      {badge && (
        <span className="text-[10px] font-mono text-[#8e96a6] shrink-0">{badge}</span>
      )}
    </button>
    {open && <div className="p-3 space-y-3 border-t border-[#242730]">{children}</div>}
  </section>
);

const MmStepperInput: React.FC<{
  label: string;
  value: number | undefined;
  step?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  showDots?: boolean;
  onChange: (val: number | undefined, commit: boolean) => void;
}> = ({ label, value, step = 0.5, min, max, placeholder, showDots = true, onChange }) => {
  const dots = value !== undefined && Number.isFinite(value) ? Math.round(value * DOTS_PER_MM) : null;
  const nudge = (dir: -1 | 1) => {
    const base = value ?? 0;
    let next = Math.round((base + dir * step) * 100) / 100;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onChange(next, true);
  };

  return (
    <label className="space-y-1 block min-w-0">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className="text-[#98a0ae] truncate">{label}</span>
        {showDots && dots !== null && (
          <span className="font-mono text-[9px] text-[#6d7585] tabular-nums shrink-0">{dots}d</span>
        )}
      </div>
      <div className="flex items-stretch gap-0.5">
        <button
          type="button"
          onClick={() => nudge(-1)}
          aria-label={`Decrease ${label}`}
          className="min-w-[36px] min-h-[38px] px-2 rounded-l-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[14px] font-mono text-[#c5cbd6] shrink-0"
        >
          -
        </button>
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === '' && placeholder) {
              onChange(undefined, false);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isFinite(parsed)) return;
            const clamped =
              min !== undefined && max !== undefined
                ? Math.max(min, Math.min(max, parsed))
                : min !== undefined
                  ? Math.max(min, parsed)
                  : parsed;
            onChange(clamped, false);
          }}
          onBlur={() => onChange(value, true)}
          className="studio-input rounded-none min-w-0 flex-1 font-mono tabular-nums px-1.5 text-center text-[12px]"
        />
        <button
          type="button"
          onClick={() => nudge(1)}
          aria-label={`Increase ${label}`}
          className="min-w-[36px] min-h-[38px] px-2 rounded-r-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[14px] font-mono text-[#c5cbd6] shrink-0"
        >
          +
        </button>
      </div>
    </label>
  );
};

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
  onToggleEraser,
  onChangeEraserSize,
  onChangeEraserRestore,
  onPromoteOverlayToText,
  onReplaceImage,
  onUploadFont,
  onOpenDivideSheet,
  onCollapse,
  pinned = false,
  onTogglePin,
  lockDrag = false,
  onToggleLockDrag,
  onToast,
  isSheet = false,
}) => {
  const [openSections, setOpenSections] = useState<Record<CanonicalSection, boolean>>({
    content: true,
    geometry: true,
    surface: false,
    thermal: false,
  });
  const [hasClipboardStyle, setHasClipboardStyle] = useState<boolean>(() => Boolean(loadDecorationClipboard()));

  const toggleSection = (sec: CanonicalSection) => {
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }));
  };

  const asideCls = isSheet
    ? 'w-full flex-1 bg-[#17181c] flex flex-col overflow-y-auto'
    : 'w-[336px] shrink-0 border-l border-[#292c34] bg-[#17181c] flex flex-col overflow-y-auto';

  const uploadedFontNames = serverFonts
    .map((f) => f.originalName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[^a-zA-Z0-9\- ]+/g, ' ').trim())
    .filter((n) => n && !BUILTIN_FONTS.includes(n));
  const allFontOptions = [...BUILTIN_FONTS, ...uploadedFontNames];

  const renderHeaderActions = () =>
    !isSheet ? (
      <div className="flex items-center gap-1 shrink-0">
        {onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? 'Unpin inspector (auto-close on deselect)' : 'Pin inspector open when deselecting'}
            className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center transition-colors ${
              pinned ? 'text-[#e85d2a] bg-[#e85d2a]/15' : 'text-[#98a0ae] hover:text-white hover:bg-[#262932]'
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
    ) : null;

  const renderLockPositionsToggle = (className = '') =>
    onToggleLockDrag ? (
      <button
        type="button"
        onClick={onToggleLockDrag}
        aria-pressed={lockDrag}
        title={
          lockDrag
            ? 'All element positions are locked — click to allow dragging again'
            : 'Lock all element positions so you can navigate and select elements easily'
        }
        className={`w-full min-h-[40px] px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-[12px] font-medium transition-colors ${
          lockDrag
            ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-[#ffd3c2]'
            : 'bg-[#1a1c22] border-[#292c34] text-[#c5cbd6] hover:bg-[#23262f] hover:text-white'
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {lockDrag ? (
            <Lock className="w-4 h-4 text-[#e85d2a] shrink-0" />
          ) : (
            <Unlock className="w-4 h-4 text-[#8e96a6] shrink-0" />
          )}
          <span className="truncate">
            {lockDrag ? 'Positions locked' : 'Lock all positions'}
          </span>
        </span>
        <span
          className={`text-[10px] font-mono uppercase tracking-wide shrink-0 ${
            lockDrag ? 'text-[#e85d2a]' : 'text-[#7f8796]'
          }`}
        >
          {lockDrag ? 'Tap to select' : 'Off'}
        </span>
      </button>
    ) : null;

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
          {renderHeaderActions()}
        </div>
        {onToggleLockDrag && (
          <div className="px-2.5 pb-2">{renderLockPositionsToggle()}</div>
        )}
      </div>
    ) : null;

  const renderLayersView = () => (
    <div className="p-3 space-y-2 flex-1 overflow-y-auto">
      {isSheet && renderLockPositionsToggle()}
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-[#7f8796] px-0.5">
        <span>Stacking Order (top to bottom)</span>
        <span className="font-mono">{scene.elements.length}</span>
      </div>
      {scene.elements.length === 0 ? (
        <div className="py-8 text-center text-[11px] text-[#7f8796]">
          No elements on this label yet. Use the + rail button to add one.
        </div>
      ) : (
        <div className="space-y-1.5">
          {[...scene.elements].reverse().map((item, revIdx) => {
            const isSel = item.id === el?.id;
            const isTop = revIdx === 0;
            const isBottom = revIdx === scene.elements.length - 1;
            const typeBadge =
              item.type === 'counter'
                ? 'CTR'
                : item.type === 'barcode'
                  ? item.format === 'qr'
                    ? 'QR'
                    : 'BAR'
                  : item.type === 'markdown'
                    ? 'MD'
                    : item.type === 'svg'
                      ? 'SVG'
                      : item.type === 'image'
                        ? 'IMG'
                        : item.type === 'shape'
                          ? 'SHP'
                          : 'TXT';
            const label =
              item.type === 'text'
                ? item.text.slice(0, 26) || 'Text'
                : item.type === 'counter'
                  ? item.template.slice(0, 26) || 'Counter'
                  : item.type === 'barcode'
                    ? item.data.slice(0, 22) || item.format.toUpperCase()
                    : item.type === 'svg'
                      ? item.originalName || 'Vector SVG'
                      : item.type === 'markdown'
                        ? item.originalName || 'Markdown'
                        : item.type === 'image'
                          ? item.asset?.originalName || 'Image'
                          : item.kind;
            return (
              <div
                key={item.id}
                onClick={() => onSelectElement(item.id)}
                className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-white'
                    : 'bg-[#111214] border-[#262932] text-[#c5cbd6] hover:border-[#3a3e49] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-[120px] flex-1">
                  <span className="text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#1d2027] text-[#98a0ae] shrink-0">
                    {typeBadge}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium truncate capitalize">{label}</div>
                    <div className="text-[10px] font-mono tabular-nums text-[#7f8796]">
                      {item.x}, {item.y} · {item.w} mm
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button type="button" disabled={isTop} onClick={() => onReorderElement(item.id, 'front')} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white disabled:opacity-25" title="Bring to front">
                    <ArrowUpToLine className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" disabled={isBottom} onClick={() => onReorderElement(item.id, 'back')} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white disabled:opacity-25" title="Send to back">
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => onChangeElement(item.id, { visible: item.visible === false }, true)} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white" title={item.visible === false ? 'Show layer' : 'Hide layer'}>
                    {item.visible === false ? <EyeOff className="w-3.5 h-3.5 text-amber-400" /> : <Eye className="w-3.5 h-3.5 opacity-70" />}
                  </button>
                  <button type="button" onClick={() => onChangeElement(item.id, { locked: !item.locked }, true)} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white" title={item.locked ? 'Unlock layer' : 'Lock layer'}>
                    {item.locked ? <Lock className="w-3.5 h-3.5 text-[#e85d2a]" /> : <Unlock className="w-3.5 h-3.5 opacity-70" />}
                  </button>
                  <button type="button" onClick={() => onDuplicateElement(item.id)} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#242731] hover:text-white" title="Duplicate layer">
                    <Copy className="w-3.5 h-3.5 opacity-70" />
                  </button>
                  <button type="button" onClick={() => onDeleteElement(item.id)} className="min-w-[34px] min-h-[34px] rounded-md flex items-center justify-center hover:bg-[#e85d2a]/15 text-[#e85d2a]/80 hover:text-[#e85d2a]" title="Delete layer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (activeTab === 'layers') {
    return (
      <aside className={asideCls}>
        {renderDesktopMenuBar()}
        {renderLayersView()}
      </aside>
    );
  }

  // Multi-selection mode when caller passes selectedElements with > 1 items
  if (selectedElements && selectedElements.length > 1) {
    const allLocked = selectedElements.every((x) => x.locked);
    const anyLocked = selectedElements.some((x) => x.locked);
    const allInvert = selectedElements.every((x) => x.invert);
    const anyInvert = selectedElements.some((x) => x.invert);
    const lockStateLabel = allLocked ? 'All locked' : anyLocked ? 'Mixed' : 'Unlocked';
    const invertStateLabel = allInvert ? 'All inverted' : anyInvert ? 'Mixed' : 'Normal';

    return (
      <aside className={asideCls}>
        {renderDesktopMenuBar()}
        <div className="px-4 py-3 border-b border-[#292c34]">
          <h2 className="text-[13px] font-semibold text-[#eceef2]">
            {selectedElements.length} elements selected
          </h2>
          <p className="text-[10px] font-mono text-[#7f8796]">
            Shared batch controls · mixed states indicated
          </p>
        </div>
        <div className="p-3 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => selectedElements.forEach((x) => onCenterElement(x.id, 'h'))}
              className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
            >
              Center H
            </button>
            <button
              type="button"
              onClick={() => selectedElements.forEach((x) => onChangeElement(x.id, { invert: !allInvert }, true, 'Batch invert'))}
              className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
            >
              Invert ({invertStateLabel})
            </button>
            <button
              type="button"
              onClick={() => selectedElements.forEach((x) => onChangeElement(x.id, { locked: !allLocked }, true, 'Batch lock'))}
              className="px-2 py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
            >
              Lock ({lockStateLabel})
            </button>
            <button
              type="button"
              onClick={() => selectedElements.forEach((x) => onDeleteElement(x.id))}
              className="px-2 py-1 rounded bg-[#e85d2a]/15 hover:bg-[#e85d2a]/25 border border-[#e85d2a]/40 text-[10.5px] text-[#f59d7a]"
            >
              Delete all
            </button>
          </div>
          <div className="text-[10px] text-[#7f8796] pt-1">
            Select a single element to edit Content/Data, exact dots geometry, and Thermal Output overrides.
          </div>
        </div>
      </aside>
    );
  }

  // Empty / sheet state
  if (!el) {
    if (!isSheet && pinned) {
      return (
        <aside className={asideCls}>
          {renderDesktopMenuBar()}
          <div className="px-4 py-2.5 border-b border-[#292c34]">
            <div className="text-[11px] font-mono tabular-nums text-[#8e96a6]">
              Empty selection · {scene.label.w}×{scene.label.h} mm
            </div>
            <div className="text-[9.5px] font-mono tabular-nums text-[#6d7585]">
              {Math.round(scene.label.w * DOTS_PER_MM)}×{Math.round(scene.label.h * DOTS_PER_MM)} dots · {DOTS_PER_MM.toFixed(1)} d/mm
            </div>
          </div>
          <div className="p-4 text-[11px] text-[#7f8796]">
            Select an element on the canvas or switch to Layers above. Unpin to auto-hide when deselected.
          </div>
        </aside>
      );
    }
    return null;
  }

  const elMissing = missingAssets.filter((m) => m.elementId === el.id);
  const updateImageConfig = (imgEl: ImageElement, patch: Partial<ImageElement['image']>, commit = true, label?: string) => {
    onChangeElement(imgEl.id, { image: { ...imgEl.image, ...patch } }, commit, label || 'Edit image');
  };

  const applyFontSelection = (target: TextElement | CounterElement, family: string) => {
    const serverFont = serverFonts.find(
      (f) => f.originalName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[^a-zA-Z0-9\- ]+/g, ' ').trim() === family
    );
    onChangeElement(
      target.id,
      {
        font: family,
        fontRef: {
          family,
          assetId: serverFont?.id,
          path: serverFont?.path,
          weight: target.weight ?? (target.bold ? 700 : 400),
          fallback: 'Plus Jakarta Sans',
        },
      },
      true,
      'Change font'
    );
  };

  const renderThermalTextWarning = (sizeMm: number, weight: number) => {
    if (sizeMm < 1.8 || (sizeMm < 2.4 && weight < 500)) {
      return (
        <div className="p-2 rounded bg-[#2a2216] border border-amber-500/40 text-[10px] text-amber-300 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Small x-height ({sizeMm.toFixed(1)} mm ≈ {Math.round(sizeMm * DOTS_PER_MM)} dots) or light stroke may blur on the {DOTS_PER_MM.toFixed(2)} dots/mm head.
          </span>
        </div>
      );
    }
    return null;
  };

  const currentDeco = resolveElementBoxDecoration(el);
  const handleDecorationChange = (nextDeco: ElementDecoration, commit = false) => {
    const patch: Partial<SceneElement> = {
      decoration: nextDeco,
      invert: nextDeco.invert,
    };
    if (el.type === 'text' || el.type === 'counter') {
      const avgPad = (nextDeco.paddingMm.left + nextDeco.paddingMm.right) / 2;
      (patch as Partial<TextElement>).border = nextDeco.border.enabled;
      (patch as Partial<TextElement>).padding = Math.round(avgPad * 10) / 10;
    }
    onChangeElement(el.id, patch, commit, 'Update decorations');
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
    const margin = 1;
    onChangeElement(
      el.id,
      { x: margin, w: Math.max(4, Math.round((scene.label.w - margin * 2) * 10) / 10) },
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

      {/* Contextual Element Header + Quick Actions */}
      <div className="px-3 py-2.5 border-b border-[#292c34] space-y-2 bg-[#14161b]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-[#eceef2] capitalize truncate">
              {el.type === 'counter' ? 'Smart Counter' : el.type === 'svg' ? 'Vector SVG' : el.type}
            </h2>
            <p className="text-[10px] font-mono tabular-nums text-[#7f8796]">
              {el.x}, {el.y} mm · {el.w} mm ({Math.round(el.w * DOTS_PER_MM)} dots)
            </p>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button type="button" title={el.visible === false ? 'Show element' : 'Hide element'} onClick={() => onChangeElement(el.id, { visible: el.visible === false }, true, el.visible === false ? 'Show' : 'Hide')} className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]">
              {el.visible === false ? <EyeOff className="w-4 h-4 text-amber-400" /> : <Eye className="w-4 h-4" />}
            </button>
            <button type="button" title={el.locked ? 'Unlock element' : 'Lock element'} onClick={() => onChangeElement(el.id, { locked: !el.locked }, true, el.locked ? 'Unlock' : 'Lock')} className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]">
              {el.locked ? <Lock className="w-4 h-4 text-[#e85d2a]" /> : <Unlock className="w-4 h-4" />}
            </button>
            <button type="button" title="Save as snippet" onClick={() => onSaveSnippet(el.id)} className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]">
              <BookmarkPlus className="w-4 h-4" />
            </button>
            <button type="button" title="Copy element" onClick={() => onCopyElement(el.id)} className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#98a0ae] hover:text-white hover:bg-[#262932]">
              <Copy className="w-4 h-4" />
            </button>
            <button type="button" title="Delete element" onClick={() => onDeleteElement(el.id)} className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#e85d2a] hover:bg-[#e85d2a]/15">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pinned Contextual Quick Actions */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onDuplicateElement(el.id)}
            title="Duplicate element"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Dup
          </button>
          <button
            type="button"
            onClick={() => handleDecorationChange({ ...currentDeco, invert: !currentDeco.invert }, true)}
            title="Toggle invert polarity"
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] flex items-center gap-1.5 transition-colors ${
              el.invert || currentDeco.invert
                ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                : 'bg-[#1e2026] hover:bg-[#2a2d36] border-[#2f333d] text-[#d5d9e2]'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" /> Invert
          </button>
          <button
            type="button"
            onClick={() => onCenterElement(el.id, 'h')}
            title="Center horizontally"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2]"
          >
            Ctr H
          </button>
          <button
            type="button"
            onClick={() => onCenterElement(el.id, 'v')}
            title="Center vertically"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2]"
          >
            Ctr V
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            title="Fit element to label width (1 mm margins)"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] flex items-center gap-1.5"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Fit W
          </button>
          <button
            type="button"
            onClick={handleResetElement}
            title="Reset transform & decorations"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#98a0ae] hover:text-white flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Body with 4 Canonical Collapsible Sections */}
      <div className="p-3 space-y-2.5">
        {/* Missing asset alert / Relink action */}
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

        {/* Overflow / quiet-zone / engine warnings */}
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

        {/* 1. CONTENT & DATA */}
        <SectionAccordion
          title="Content & Data"
          badge={el.type.toUpperCase()}
          open={openSections.content}
          onToggle={() => toggleSection('content')}
        >
          {/* TEXT ELEMENT */}
          {el.type === 'text' && (() => {
            const t = el as TextElement;
            const weight = t.weight ?? (t.bold ? 700 : 400);
            return (
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Text</span>
                  <textarea
                    rows={2}
                    value={t.text}
                    onChange={(e) => onChangeElement(t.id, { text: e.target.value }, false)}
                    onBlur={() => onChangeElement(t.id, { text: t.text }, true, 'Edit text')}
                    className="studio-input resize-y"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#98a0ae]">Font</span>
                    {onUploadFont && (
                      <label className="text-[10px] text-[#e85d2a] hover:text-[#f26c3b] cursor-pointer">
                        + Upload font
                        <input
                          type="file"
                          accept=".ttf,.otf,.woff2"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const ref = await onUploadFont(f);
                              if (ref) onChangeElement(t.id, { font: ref.family, fontRef: ref }, true, 'Upload font');
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <select value={t.fontRef?.family || t.font} onChange={(e) => applyFontSelection(t, e.target.value)} className="studio-input text-[11px]">
                    {allFontOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Size (mm)</span>
                    <input type="number" step={0.2} min={1} max={28} value={t.size} onChange={(e) => onChangeElement(t.id, { size: Math.max(1, Number(e.target.value) || 3) }, false)} onBlur={() => onChangeElement(t.id, { size: t.size }, true, 'Resize text')} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Size (pt)</span>
                    <input
                      type="number"
                      step={0.5}
                      min={3}
                      max={80}
                      value={Math.round(t.size * MM_TO_PT * 10) / 10}
                      onChange={(e) => {
                        const mm = Math.round(((Number(e.target.value) || 10) / MM_TO_PT) * 10) / 10;
                        onChangeElement(t.id, { size: Math.max(1, Math.min(28, mm)) }, false);
                      }}
                      onBlur={() => onChangeElement(t.id, { size: t.size }, true, 'Resize text pt')}
                      className="studio-input font-mono tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Weight</span>
                    <select value={weight} onChange={(e) => onChangeElement(t.id, { weight: Number(e.target.value), bold: Number(e.target.value) >= 600 }, true, 'Font weight')} className="studio-input font-mono text-[11px]">
                      {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Tracking (mm)</span>
                    <input type="number" step={0.05} min={-0.5} max={3} value={t.tracking ?? 0} onChange={(e) => onChangeElement(t.id, { tracking: Number(e.target.value) || 0 }, false)} onBlur={() => onChangeElement(t.id, { tracking: t.tracking }, true, 'Tracking')} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Line height</span>
                    <input type="number" step={0.05} min={0.9} max={2.6} value={t.lineHeight ?? 1.2} onChange={(e) => onChangeElement(t.id, { lineHeight: Math.max(0.9, Number(e.target.value) || 1.2) }, false)} onBlur={() => onChangeElement(t.id, { lineHeight: t.lineHeight }, true, 'Line height')} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Align H</span>
                    <select value={t.align} onChange={(e) => onChangeElement(t.id, { align: e.target.value as TextAlign }, true, 'Align text')} className="studio-input text-[11px]">
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label className="space-y-0.5 col-span-2">
                    <span className="text-[10px] text-[#98a0ae]">Vertical Align</span>
                    <select value={t.vAlign || 'top'} onChange={(e) => onChangeElement(t.id, { vAlign: e.target.value as VerticalAlign }, true, 'Vertical align')} className="studio-input text-[11px]">
                      <option value="top">Top</option>
                      <option value="middle">Middle</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </label>
                </div>

                {renderThermalTextWarning(t.size, weight)}

                <div className="flex flex-wrap gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={t.wrap !== false} onChange={(e) => onChangeElement(t.id, { wrap: e.target.checked }, true, 'Wrap')} className="accent-[#e85d2a]" />
                    Wrap
                  </label>
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={Boolean(t.shrinkToFit)} onChange={(e) => onChangeElement(t.id, { shrinkToFit: e.target.checked }, true, 'Shrink to fit')} className="accent-[#e85d2a]" />
                    Shrink-fit
                  </label>
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={Boolean(t.italic)} onChange={(e) => onChangeElement(t.id, { italic: e.target.checked }, true, 'Toggle italic')} className="accent-[#e85d2a]" />
                    Italic
                  </label>
                </div>
              </div>
            );
          })()}

          {/* SMART COUNTER (full typography parity with Text) */}
          {el.type === 'counter' && (() => {
            const c = el as CounterElement;
            const weight = c.weight ?? (c.bold ? 700 : 400);
            return (
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Template</span>
                  <input type="text" value={c.template} onChange={(e) => onChangeElement(c.id, { template: e.target.value }, false)} onBlur={() => onChangeElement(c.id, { template: c.template }, true, 'Edit counter template')} className="studio-input font-mono text-[11px]" />
                </label>
                <div className="flex flex-wrap gap-1">
                  {['{n}', '{serial}', '{date}', '{time}'].map((tok) => (
                    <button key={tok} type="button" onClick={() => onChangeElement(c.id, { template: `${c.template}${c.template ? ' ' : ''}${tok}` }, true, 'Insert token')} className="px-2 py-0.5 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] font-mono text-[#d5d9e2]">
                      +{tok}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Start</span>
                    <input type="number" value={c.start} onChange={(e) => onChangeElement(c.id, { start: Number(e.target.value) || 0 }, true, 'Edit start')} className="studio-input font-mono tabular-nums px-1.5" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Step</span>
                    <input type="number" min={1} value={c.step} onChange={(e) => onChangeElement(c.id, { step: Math.max(1, Number(e.target.value) || 1) }, true, 'Edit step')} className="studio-input font-mono tabular-nums px-1.5" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Pad</span>
                    <input type="number" min={1} max={10} value={c.padWidth} onChange={(e) => onChangeElement(c.id, { padWidth: Math.max(1, Math.min(10, Number(e.target.value) || 1)) }, true, 'Edit padding')} className="studio-input font-mono tabular-nums px-1.5" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Prefix</span>
                    <input type="text" value={c.prefix} onChange={(e) => onChangeElement(c.id, { prefix: e.target.value }, true, 'Edit prefix')} className="studio-input font-mono text-[11px]" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Suffix</span>
                    <input type="text" value={c.suffix} onChange={(e) => onChangeElement(c.id, { suffix: e.target.value }, true, 'Edit suffix')} className="studio-input font-mono text-[11px]" />
                  </label>
                </div>
                <div className="p-2 rounded bg-[#111214] border border-[#292c34] space-y-0.5 text-[10px] font-mono tabular-nums">
                  <div className="text-[#7f8796]">Per-copy preview</div>
                  <div className="text-[#eceef2]">#1 → {resolveCounterText(c, 0, serialNumber)}</div>
                  <div className="text-[#98a0ae]">#2 → {resolveCounterText(c, 1, serialNumber)}</div>
                </div>
                <select value={c.fontRef?.family || c.font} onChange={(e) => applyFontSelection(c, e.target.value)} className="studio-input text-[11px]">
                  {allFontOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Size (mm)</span>
                    <input type="number" step={0.2} min={1} max={22} value={c.size} onChange={(e) => onChangeElement(c.id, { size: Math.max(1, Number(e.target.value) || 2.6) }, true, 'Resize counter')} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Weight</span>
                    <select value={weight} onChange={(e) => onChangeElement(c.id, { weight: Number(e.target.value), bold: Number(e.target.value) >= 600 }, true)} className="studio-input font-mono text-[11px]">
                      {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Tracking (mm)</span>
                    <input type="number" step={0.05} min={-0.5} max={3} value={c.tracking ?? 0} onChange={(e) => onChangeElement(c.id, { tracking: Number(e.target.value) || 0 }, true)} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Align H</span>
                    <select value={c.align} onChange={(e) => onChangeElement(c.id, { align: e.target.value as TextAlign }, true, 'Align counter')} className="studio-input text-[11px]">
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
                {renderThermalTextWarning(c.size, weight)}
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={c.wrap !== false} onChange={(e) => onChangeElement(c.id, { wrap: e.target.checked }, true)} className="accent-[#e85d2a]" />
                    Wrap
                  </label>
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={Boolean(c.shrinkToFit)} onChange={(e) => onChangeElement(c.id, { shrinkToFit: e.target.checked }, true)} className="accent-[#e85d2a]" />
                    Shrink-fit
                  </label>
                  <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={Boolean(c.italic)} onChange={(e) => onChangeElement(c.id, { italic: e.target.checked }, true)} className="accent-[#e85d2a]" />
                    Italic
                  </label>
                </div>
              </div>
            );
          })()}

          {/* BARCODE / QR */}
          {el.type === 'barcode' && (() => {
            const b = el as BarcodeElement;
            return (
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Encoded data</span>
                  <input type="text" value={b.data} onChange={(e) => onChangeElement(b.id, { data: e.target.value }, true, 'Edit barcode')} className="studio-input font-mono" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Symbology format</span>
                  <select value={b.format} onChange={(e) => onChangeElement(b.id, { format: e.target.value as BarcodeFormat }, true, 'Change barcode format')} className="studio-input font-mono">
                    {BARCODE_FORMATS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                </label>
                {b.format !== 'qr' && (
                  <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={b.showText !== false} onChange={(e) => onChangeElement(b.id, { showText: e.target.checked }, true, 'Toggle barcode text')} className="accent-[#e85d2a]" />
                    Show human-readable digits
                  </label>
                )}
              </div>
            );
          })()}

          {/* SHAPE (now wires full ShapeDash enum!) */}
          {el.type === 'shape' && (() => {
            const s = el as ShapeElement;
            const activeDash: ShapeDash = s.dash ?? (s.dashed ? 'dashed' : 'solid');
            return (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Stroke (mm)</span>
                    <input type="number" step={0.1} min={0.1} max={5} value={s.stroke} onChange={(e) => onChangeElement(s.id, { stroke: Math.max(0.1, Number(e.target.value) || 0.3) }, true, 'Change stroke')} className="studio-input font-mono tabular-nums" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[#98a0ae]">Line style</span>
                    <select
                      value={activeDash}
                      onChange={(e) => {
                        const dash = e.target.value as ShapeDash;
                        onChangeElement(s.id, { dash, dashed: dash === 'dashed' }, true, 'Shape line style');
                      }}
                      className="studio-input text-[11px] capitalize"
                    >
                      {SHAPE_DASH_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  {s.kind === 'rect' && (
                    <label className="space-y-0.5 col-span-2">
                      <span className="text-[10px] text-[#98a0ae]">Corner radius (mm)</span>
                      <input type="number" step={0.2} min={0} max={12} value={s.radius ?? 0} onChange={(e) => onChangeElement(s.id, { radius: Math.max(0, Number(e.target.value) || 0) }, true, 'Corner radius')} className="studio-input font-mono tabular-nums" />
                    </label>
                  )}
                </div>
                {s.kind !== 'line' && (
                  <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
                    <input type="checkbox" checked={Boolean(s.fill)} onChange={(e) => onChangeElement(s.id, { fill: e.target.checked }, true, 'Toggle fill')} className="accent-[#e85d2a]" />
                    Filled solid shape
                  </label>
                )}
              </div>
            );
          })()}

          {/* MARKDOWN ELEMENT */}
          {el.type === 'markdown' && (
            <MarkdownElementInspector
              el={el as MarkdownElement}
              serverFonts={serverFonts}
              onChange={(patch, commit, label) => onChangeElement(el.id, patch, commit, label)}
              onUploadFont={onUploadFont}
              onToast={onToast}
            />
          )}

          {/* VECTOR SVG ELEMENT */}
          {el.type === 'svg' && (
            <SvgElementInspector
              el={el as SvgElement}
              labelDither={scene.dither}
              density={scene.density}
              onChange={(patch, commit, label) => onChangeElement(el.id, patch, commit, label)}
              onToast={onToast}
            />
          )}

          {/* IMAGE ELEMENT (duplicate Rotate buttons removed — consolidated in Geometry!) */}
          {el.type === 'image' && (() => {
            const img = el as ImageElement;
            const div: ImageDivideConfig = img.image.divide || {
              enabled: false,
              mode: 'grid',
              cols: 2,
              rows: 2,
              tileWmm: 48,
              tileHmm: 38,
              overlapMm: 2,
              regMarks: true,
              tileLabels: true,
            };
            const divInfo = computeDivideLayout(img, div);
            const tabs: Array<{ id: ImageToolTab; label: string }> = [
              { id: 'transform', label: 'Source' },
              { id: 'crop', label: 'Crop' },
              { id: 'adjust', label: 'Curves' },
              { id: 'filter', label: 'Filter' },
              { id: 'divide', label: 'Divide' },
              { id: 'more', label: 'Mask' },
            ];

            return (
              <div className="space-y-3">
                {img.asset && (
                  <div className="px-2 py-1 rounded bg-[#111214] border border-[#262932] text-[10px] font-mono text-[#7f8796] flex items-center justify-between gap-2">
                    <span className="truncate">{img.asset.originalName}</span>
                    <span className="shrink-0">{img.asset.hash.slice(0, 8)}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#111214] border border-[#292c34]">
                  {tabs.map((t) => (
                    <button key={t.id} type="button" onClick={() => onImageToolTabChange(t.id)} className={`px-1.5 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${imageToolTab === t.id ? 'bg-[#e85d2a] text-white' : 'text-[#98a0ae] hover:text-white hover:bg-[#1e2026]'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>

                {imageToolTab === 'transform' && (
                  <div className="space-y-2.5">
                    <label className="block space-y-1">
                      <span className="text-[10px] text-[#98a0ae]">Fit mode</span>
                      <select value={img.image.fit || 'contain'} onChange={(e) => updateImageConfig(img, { fit: e.target.value as 'contain' | 'cover' | 'stretch' }, true, 'Change image fit')} className="studio-input text-[11px]">
                        <option value="contain">Contain (preserve aspect)</option>
                        <option value="cover">Cover (fill box)</option>
                        <option value="stretch">Stretch</option>
                      </select>
                    </label>
                    <label className="w-full py-1.5 px-3 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#eceef2] flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Replace image file
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onReplaceImage(img.id, f); e.target.value = ''; }} />
                    </label>
                  </div>
                )}

                {imageToolTab === 'crop' && (
                  <div className="space-y-2.5">
                    <button type="button" onClick={() => onToggleCrop(!cropMode)} className={`w-full py-1.5 px-3 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${cropMode ? 'bg-[#e85d2a] text-white' : 'bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#eceef2]'}`}>
                      <Crop className="w-3.5 h-3.5" />
                      {cropMode ? 'Editing crop box on canvas…' : 'Open on-canvas crop box'}
                    </button>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {(['x', 'y', 'w', 'h'] as const).map((k) => {
                        const base = img.crop || { x: 0, y: 0, w: img.naturalW, h: img.naturalH };
                        return (
                          <label key={k} className="space-y-0.5">
                            <span className="text-[#98a0ae] uppercase text-[10px]">{k} (px)</span>
                            <input type="number" value={base[k]} onChange={(e) => onChangeElement(img.id, { crop: { ...base, [k]: Math.max(k === 'w' || k === 'h' ? 8 : 0, Number(e.target.value) || 0) } }, true, 'Adjust crop')} className="studio-input font-mono tabular-nums" />
                          </label>
                        );
                      })}
                    </div>
                    {img.crop && (
                      <button type="button" onClick={() => onChangeElement(img.id, { crop: undefined }, true, 'Reset crop')} className="w-full py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] text-[11px] text-[#d5d9e2]">Reset crop</button>
                    )}
                  </div>
                )}

                {imageToolTab === 'adjust' && (
                  <CurvesEditor
                    curve={img.image.curve || DEFAULT_CURVE}
                    histogram={histogram}
                    onChange={(curve) => updateImageConfig(img, { curve }, false)}
                    onCommit={(curve) => updateImageConfig(img, { curve }, true, 'Adjust tone curve')}
                  />
                )}

                {imageToolTab === 'filter' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['none', 'bw', 'sharpen', 'posterize'] as ImageFilterPreset[]).map((preset) => (
                        <button key={preset} type="button" onClick={() => updateImageConfig(img, { filter: preset }, true, `Filter: ${preset}`)} className={`py-1.5 rounded text-[11px] font-medium capitalize border transition-colors ${(img.image.filter || 'none') === preset ? 'bg-[#e85d2a] border-[#e85d2a] text-white' : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'}`}>
                          {preset === 'bw' ? 'High B&W' : preset}
                        </button>
                      ))}
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[10px] text-[#98a0ae]">Per-image dither</span>
                      <select value={img.image.dither || 'inherit'} onChange={(e) => updateImageConfig(img, { dither: e.target.value as 'inherit' | 'threshold' | 'floyd' }, true, 'Per-image dither')} className="studio-input text-[11px]">
                        <option value="inherit">Use label default ({scene.dither})</option>
                        <option value="threshold">Threshold (crisp logo)</option>
                        <option value="floyd">Floyd-Steinberg (photo)</option>
                      </select>
                    </label>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#98a0ae]">Threshold bias</span>
                        <span className="font-mono tabular-nums text-[#eceef2]">{img.image.thresholdBias || 0}</span>
                      </div>
                      <input
                        type="range"
                        min={-60}
                        max={60}
                        value={img.image.thresholdBias || 0}
                        onChange={(e) => updateImageConfig(img, { thresholdBias: Number(e.target.value) }, false)}
                        onPointerUp={(e) => updateImageConfig(img, { thresholdBias: Number((e.target as HTMLInputElement).value) }, true, 'Threshold bias')}
                        onTouchEnd={(e) => updateImageConfig(img, { thresholdBias: Number((e.target as HTMLInputElement).value) }, true, 'Threshold bias')}
                        onKeyUp={(e) => updateImageConfig(img, { thresholdBias: Number((e.target as HTMLInputElement).value) }, true, 'Threshold bias')}
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                )}

                {imageToolTab === 'divide' && (
                  <div className="space-y-2.5">
                    <label className="flex items-center justify-between text-[11px] text-[#eceef2] cursor-pointer">
                      <span className="flex items-center gap-1.5 font-medium"><Grid2x2 className="w-3.5 h-3.5 text-[#e85d2a]" /> Enable tile-print</span>
                      <input type="checkbox" checked={div.enabled} onChange={(e) => updateImageConfig(img, { divide: { ...div, enabled: e.target.checked } }, true, 'Toggle divide')} className="accent-[#e85d2a]" />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#98a0ae]">Cols</span>
                        <input type="number" min={1} max={6} value={div.cols} onChange={(e) => updateImageConfig(img, { divide: { ...div, cols: Math.max(1, Math.min(6, Number(e.target.value) || 2)) } }, true)} className="studio-input font-mono tabular-nums" />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#98a0ae]">Rows</span>
                        <input type="number" min={1} max={6} value={div.rows} onChange={(e) => updateImageConfig(img, { divide: { ...div, rows: Math.max(1, Math.min(6, Number(e.target.value) || 2)) } }, true)} className="studio-input font-mono tabular-nums" />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#98a0ae]">Max Tile W</span>
                        <input type="number" min={10} max={MAX_WIDTH_MM} value={div.tileWmm} onChange={(e) => updateImageConfig(img, { divide: { ...div, tileWmm: Math.max(10, Math.min(MAX_WIDTH_MM, Number(e.target.value) || 48)) } }, true)} className="studio-input font-mono tabular-nums" />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#98a0ae]">Overlap mm</span>
                        <input type="number" step={0.5} min={0} max={8} value={div.overlapMm} onChange={(e) => updateImageConfig(img, { divide: { ...div, overlapMm: Math.max(0, Math.min(8, Number(e.target.value) || 0)) } }, true)} className="studio-input font-mono tabular-nums" />
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-[#d5d9e2] cursor-pointer">
                      <input type="checkbox" checked={div.regMarks} onChange={(e) => updateImageConfig(img, { divide: { ...div, regMarks: e.target.checked } }, true)} className="accent-[#e85d2a]" />
                      Registration marks
                    </label>
                    <div className="p-2 rounded bg-[#111214] border border-[#292c34] text-[10px] font-mono text-[#d5d9e2]">
                      {divInfo.cols}×{divInfo.rows} tiles · {Math.round(divInfo.totalWmm)}×{Math.round(divInfo.totalHmm)} mm
                    </div>
                    {div.enabled && (
                      <button type="button" onClick={onOpenDivideSheet} className="w-full py-1.5 rounded bg-[#e85d2a] text-white text-[11px] font-medium">Open Contact Sheet</button>
                    )}
                  </div>
                )}

                {imageToolTab === 'more' && (
                  <div className="space-y-2.5">
                    <button type="button" onClick={() => onToggleEraser(!eraserMode)} className={`w-full py-1.5 px-3 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 ${eraserMode ? 'bg-[#e85d2a] text-white' : 'bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#eceef2]'}`}>
                      <Eraser className="w-3.5 h-3.5" /> {eraserMode ? 'Brushing mask…' : 'Open eraser brush'}
                    </button>
                    <div className="flex p-0.5 rounded bg-[#111214] border border-[#292c34] text-[10.5px]">
                      <button type="button" onClick={() => onChangeEraserRestore(false)} className={`flex-1 py-1 rounded ${!eraserRestore ? 'bg-[#262932] text-white' : 'text-[#98a0ae]'}`}>Erase</button>
                      <button type="button" onClick={() => onChangeEraserRestore(true)} className={`flex-1 py-1 rounded ${eraserRestore ? 'bg-[#262932] text-white' : 'text-[#98a0ae]'}`}>Restore</button>
                    </div>
                    <input type="range" min={6} max={48} value={eraserSizePx} onChange={(e) => onChangeEraserSize(Number(e.target.value))} className="w-full studio-slider" />
                    {img.mask && (
                      <button type="button" onClick={() => onChangeElement(img.id, { mask: undefined }, true, 'Clear mask')} className="w-full py-1 rounded bg-[#1e2026] text-[11px] text-[#d5d9e2]">Clear mask</button>
                    )}
                    <label className="flex items-center justify-between text-[11px] text-[#eceef2] pt-2 border-t border-[#292c34] cursor-pointer">
                      <span>Flattened text caption</span>
                      <input
                        type="checkbox"
                        checked={Boolean(img.image.textOverlay?.enabled)}
                        onChange={(e) => updateImageConfig(img, { textOverlay: { enabled: e.target.checked, text: img.image.textOverlay?.text || 'CAPTION', sizeMm: img.image.textOverlay?.sizeMm || 3.5, yPct: img.image.textOverlay?.yPct ?? 82, color: img.image.textOverlay?.color || 'white', bgBox: img.image.textOverlay?.bgBox ?? true } }, true)}
                        className="accent-[#e85d2a]"
                      />
                    </label>
                    {img.image.textOverlay?.enabled && (
                      <div className="space-y-2">
                        <input type="text" value={img.image.textOverlay.text} onChange={(e) => updateImageConfig(img, { textOverlay: { ...img.image.textOverlay!, text: e.target.value } }, true)} className="studio-input" />
                        <button type="button" onClick={() => onPromoteOverlayToText(img)} className="text-[11px] text-[#e85d2a]">Promote to live text</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </SectionAccordion>

        {/* 2. GEOMETRY & PLACEMENT (mm ↔ dots + steppers + rotation + z-order) */}
        <SectionAccordion
          title="Geometry & Placement"
          badge={`${el.x},${el.y} mm`}
          open={openSections.geometry}
          onToggle={() => toggleSection('geometry')}
        >
          <div className="grid grid-cols-2 gap-2">
            <MmStepperInput
              label="X (mm)"
              value={el.x}
              step={0.5}
              onChange={(val, commit) => onChangeElement(el.id, { x: val ?? 0 }, commit, 'Move X')}
            />
            <MmStepperInput
              label="Y (mm)"
              value={el.y}
              step={0.5}
              onChange={(val, commit) => onChangeElement(el.id, { y: val ?? 0 }, commit, 'Move Y')}
            />
            <MmStepperInput
              label="W (mm)"
              value={el.w}
              step={0.5}
              min={1}
              max={scene.label.w}
              onChange={(val, commit) => onChangeElement(el.id, { w: Math.max(1, val ?? 1) }, commit, 'Resize W')}
            />
            <MmStepperInput
              label="H (mm)"
              value={el.h}
              step={0.5}
              min={0.2}
              placeholder="auto"
              onChange={(val, commit) => onChangeElement(el.id, { h: val }, commit, 'Resize H')}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[#98a0ae]">
              <span>Rotation (°)</span>
              <span className="font-mono text-[#eceef2]">{el.angle || 0}°</span>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => onChangeElement(el.id, { angle: Math.round(((el.angle || 0) - 90 + 360) % 360) }, true, 'Rotate -90°')} className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] flex items-center justify-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" /> -90°
              </button>
              <button type="button" onClick={() => onChangeElement(el.id, { angle: 0 }, true, 'Reset angle')} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px]">
                0°
              </button>
              <button type="button" onClick={() => onChangeElement(el.id, { angle: Math.round(((el.angle || 0) + 90) % 360) }, true, 'Rotate +90°')} className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] flex items-center justify-center gap-1.5">
                <RotateCw className="w-3.5 h-3.5" /> +90°
              </button>
            </div>
            <input
              type="number"
              step={1}
              value={el.angle || 0}
              onChange={(e) => onChangeElement(el.id, { angle: Number(e.target.value) || 0 }, true, 'Rotate')}
              className="studio-input font-mono tabular-nums text-[12px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onReorderElement(el.id, 'front')} className="min-h-[38px] py-2 px-2 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5">
              <ArrowUpToLine className="w-3.5 h-3.5" /> Bring front
            </button>
            <button type="button" onClick={() => onReorderElement(el.id, 'back')} className="min-h-[38px] py-2 px-2 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5">
              <ArrowDownToLine className="w-3.5 h-3.5" /> Send back
            </button>
          </div>
        </SectionAccordion>

        {/* 3. SURFACE & DECORATIONS (shared reusable <DecorationControls /> across element types!) */}
        <SectionAccordion
          title="Surface & Decorations"
          badge={decoActiveCount > 0 ? `${decoActiveCount} on` : `${Math.round((el.opacity ?? 1) * 100)}%`}
          open={openSections.surface}
          onToggle={() => toggleSection('surface')}
        >
          {/* Opacity (with pointer/touch/key commit fix!) */}
          <div className="space-y-1">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-[#98a0ae]">Opacity</span>
              <span className="font-mono tabular-nums text-[#eceef2]">{Math.round((el.opacity ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={el.opacity ?? 1}
              onChange={(e) => onChangeElement(el.id, { opacity: Number(e.target.value) }, false)}
              onPointerUp={(e) => onChangeElement(el.id, { opacity: Number((e.target as HTMLInputElement).value) }, true, 'Opacity')}
              onTouchEnd={(e) => onChangeElement(el.id, { opacity: Number((e.target as HTMLInputElement).value) }, true, 'Opacity')}
              onKeyUp={(e) => onChangeElement(el.id, { opacity: Number((e.target as HTMLInputElement).value) }, true, 'Opacity')}
              className="w-full studio-slider"
            />
          </div>

          {el.type === 'markdown' ? (
            <div className="text-[11px] text-[#8e96a6] p-2.5 rounded-lg bg-[#111214] border border-[#262932]">
              Markdown sub-elements (`H1–H6`, `Paragraph`, `Table`, `List`, `Blockquote`, `Code`, `HR`) each configure their own Box &amp; Rule Decorations inside <span className="text-[#eceef2]">Content &amp; Data</span> above.
            </div>
          ) : (
            <div className="space-y-2.5 pt-1 border-t border-[#242730]">
              {/* Copy / Paste Decoration Subset */}
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    saveDecorationClipboard(currentDeco);
                    setHasClipboardStyle(true);
                    onToast('Copied surface decoration');
                  }}
                  className="flex-1 min-h-[38px] py-1.5 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" /> Copy style
                </button>
                <button
                  type="button"
                  disabled={!hasClipboardStyle}
                  onClick={() => {
                    const clip = loadDecorationClipboard();
                    if (!clip) return;
                    handleDecorationChange(clip, true);
                    onToast('Applied copied decoration');
                  }}
                  className="flex-1 min-h-[38px] py-1.5 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] disabled:opacity-35 flex items-center justify-center gap-1.5"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" /> Paste style
                </button>
              </div>

              <DecorationControls
                value={currentDeco}
                elementLabel={el.type.toUpperCase()}
                onChange={(next, commit) => handleDecorationChange(next, commit)}
                onReset={() => handleDecorationChange(createDefaultElementDecoration(), true)}
              />
            </div>
          )}
        </SectionAccordion>

        {/* 4. THERMAL OUTPUT (printer capabilities, dither/cut/feed hints, barcode/text safety) */}
        <SectionAccordion
          title="Thermal Output"
          badge={`${DOTS_PER_MM.toFixed(1)} d/mm`}
          open={openSections.thermal}
          onToggle={() => toggleSection('thermal')}
        >
          <div className="p-2 rounded bg-[#111214] border border-[#262932] space-y-1 text-[10px] font-mono text-[#98a0ae]">
            <div className="flex justify-between">
              <span>Active sheet</span>
              <span className="text-[#eceef2]">{scene.label.w}×{scene.label.h} mm</span>
            </div>
            <div className="flex justify-between">
              <span>Print head</span>
              <span className="text-[#eceef2]">≤ {MAX_WIDTH_MM} mm · {DOTS_PER_MM.toFixed(2)} d/mm</span>
            </div>
            <div className="flex justify-between">
              <span>Label dither / density</span>
              <span className="text-[#eceef2]">{scene.dither} · D{scene.density} S{scene.speed}</span>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Cut / feed hint</span>
            <select
              value={el.cutFeedHint || 'none'}
              onChange={(e) => onChangeElement(el.id, { cutFeedHint: e.target.value as CutFeedHint }, true, 'Cut/feed hint')}
              className="studio-input text-[11px]"
            >
              <option value="none">None (continuous feed)</option>
              <option value="cut">Cut after element</option>
              <option value="perforate">Perforate guide</option>
              <option value="feed">Extra feed margin</option>
            </select>
          </label>

          {el.type === 'barcode' && (
            <div className="text-[10px] text-[#98a0ae] bg-[#1a1c22] border border-[#272a33] rounded p-2">
              Keep ≥ 1.5 mm quiet zone around edges, ≥ 18 mm width for 1D codes, and ≥ 12 mm for QR codes for reliable optical scans.
            </div>
          )}
        </SectionAccordion>
      </div>
    </aside>
  );
};
