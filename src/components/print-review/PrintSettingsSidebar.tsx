import React, { useState } from 'react';
import {
  BookmarkPlus,
  Grid2x2,
  Scissors,
  ScrollText,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  DOTS_PER_MM,
  MAX_WIDTH_BYTES,
  MAX_WIDTH_DOTS,
  MAX_WIDTH_MM,
  type LabelScene,
  type RollTrackerState,
  type SheetPreset,
} from '../../types/studio';
import { MAX_LABEL_HEIGHT_MM } from '../../constants/studioConfig';
import type { HeadWidths } from '../../utils/printerClient';
import {
  computeExportPixelInfo,
  EXPORT_DPI_OPTIONS,
  type SplitPlan,
} from '../../utils/printSplitPdf';
import { formatLengthMm, getRemainingLengthMm } from '../../utils/rollTracker';
import { RollLengthCard } from '../common/RollLengthCard';
import { DENSITY_RANGE, SPEED_RANGE } from './printReviewConfig';
import { PrintSplitSection } from './PrintSplitSection';
import { FoldableSection, TreeSubsection } from './PrintSettingsTree';

export interface PrintSettingsSidebarProps {
  scene: LabelScene;
  copies: number;
  requiredLengthMm: number;
  rollTracker: RollTrackerState;
  sheetPresets: SheetPreset[];
  headWidths?: HeadWidths | null;
  renderedDims?: { w: number; h: number; wBytes: number; gsBytes: number };
  splitEnabled: boolean;
  splitCount: number;
  pageWidthMm: number;
  splitPlan: SplitPlan;
  downscaled: boolean;
  exportDpi: number;
  onChangeExportDpi: (dpi: number) => void;
  onUpdateQuality: (patch: { density?: number; speed?: number }) => void;
  onUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  onTrimHeight: () => void;
  onApplySheetPreset: (preset: SheetPreset) => void;
  onSaveSheetPreset: (name: string) => void;
  onDeleteSheetPreset: (id: string) => void;
  onSelectRollPreset: (preset: SheetPreset) => void;
  onToggleRollResetOnApply: (checked: boolean) => void;
  onManualResetRoll: () => void;
  onChangeRollTotalLengthM: (meters: number) => void;
  onToggleSplitEnabled: (enabled: boolean) => void;
  onChangeSplitCount: (count: number) => void;
  onChangePageWidthMm: (widthMm: number) => void;
}

export const PrintSettingsSidebar: React.FC<PrintSettingsSidebarProps> = ({
  scene,
  copies,
  requiredLengthMm,
  rollTracker,
  sheetPresets,
  headWidths = null,
  renderedDims,
  splitEnabled,
  splitCount,
  pageWidthMm,
  splitPlan,
  downscaled,
  exportDpi,
  onChangeExportDpi,
  onUpdateQuality,
  onUpdateScene,
  onTrimHeight,
  onApplySheetPreset,
  onSaveSheetPreset,
  onDeleteSheetPreset,
  onSelectRollPreset,
  onToggleRollResetOnApply,
  onManualResetRoll,
  onChangeRollTotalLengthM,
  onToggleSplitEnabled,
  onChangeSplitCount,
  onChangePageWidthMm,
}) => {
  const [presetName, setPresetName] = useState('');

  // Top-level foldable sections
  const [openSections, setOpenSections] = useState({
    sheet: true,
    quality: true,
    layout: splitEnabled || scene.nup.enabled,
  });

  // Nested foldable tree subsections
  const [openTrees, setOpenTrees] = useState({
    dimensions: true,
    roll: true,
    presets: false,
    split: splitEnabled,
    nup: scene.nup.enabled,
  });

  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleTree = (key: keyof typeof openTrees) =>
    setOpenTrees((prev) => ({ ...prev, [key]: !prev[key] }));

  const densitySpeedWarn = scene.density >= 8 && scene.speed <= 2;
  const faintWarn = scene.density <= 3 && scene.speed >= 4;

  const remainingMm = getRemainingLengthMm(rollTracker);
  const rollOverflow = requiredLengthMm > remainingMm || remainingMm <= 0;

  const targetWMm = splitEnabled ? splitPlan.pageWidthMm : scene.label.w;
  const targetHMm = splitEnabled ? splitPlan.stripHeightMm : scene.label.h;
  const nativeDpi = Math.round(DOTS_PER_MM * 25.4);
  const nativePrintInfo = computeExportPixelInfo(targetWMm, targetHMm, nativeDpi);
  const useRenderedBorderless = Boolean(scene.borderless && !splitEnabled && renderedDims && renderedDims.w > 0);
  const directPrintW = useRenderedBorderless
    ? renderedDims!.w
    : scene.borderless && !splitEnabled
    ? MAX_WIDTH_DOTS
    : Math.min(MAX_WIDTH_DOTS, nativePrintInfo.widthPx);
  const directPrintH = useRenderedBorderless
    ? renderedDims!.h
    : nativePrintInfo.widthPx > 0 && directPrintW !== nativePrintInfo.widthPx
    ? Math.max(16, Math.round(nativePrintInfo.heightPx * (directPrintW / nativePrintInfo.widthPx)))
    : nativePrintInfo.heightPx;
  const directPrintBytes = useRenderedBorderless ? renderedDims!.wBytes : Math.ceil(directPrintW / 8);
  const exportInfo = computeExportPixelInfo(targetWMm, targetHMm, exportDpi);

  const layoutBadge = splitEnabled && scene.nup.enabled
    ? 'Split + N-up'
    : splitEnabled
    ? `Split ${splitCount}×`
    : scene.nup.enabled
    ? `N-up ${scene.nup.cols}×${scene.nup.rows}`
    : 'Single';

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveSheetPreset(trimmed);
    setPresetName('');
  };

  return (
    <aside className="w-full md:w-[320px] lg:w-[344px] shrink-0 border-t md:border-t-0 md:border-l border-[#292c34] bg-[#14151a] p-3 md:overflow-y-auto space-y-2.5">
      {/* 1. Sheet & Roll (Tree) */}
      <FoldableSection
        title="Sheet & Roll"
        icon={<ScrollText className="w-3.5 h-3.5" />}
        badge={
          rollOverflow
            ? 'Short!'
            : `${scene.label.w}×${scene.label.h} mm`
        }
        tone={rollOverflow ? 'danger' : 'default'}
        open={openSections.sheet}
        onToggle={() => toggleSection('sheet')}
      >
        {/* Tree 2a: Dimensions */}
        <TreeSubsection
          title="Dimensions"
          badge={`${directPrintW}×${directPrintH}d · ${directPrintBytes} B`}
          open={openTrees.dimensions}
          onToggle={() => toggleTree('dimensions')}
        >
          {headWidths && (
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#98a0ae]">Head width (printer bridge)</span>
              <select
                value=""
                onChange={(e) => {
                  const dots = Number(e.target.value);
                  if (!dots) return;
                  onUpdateScene(
                    {
                      label: {
                        ...scene.label,
                        w: Math.max(10, Math.min(MAX_WIDTH_MM, dots / DOTS_PER_MM)),
                      },
                    },
                    'Head width'
                  );
                }}
                className="studio-input w-full text-[11px]"
              >
                <option value="">Choose a head width…</option>
                {Object.entries(headWidths.widths)
                  .filter(([dots]) => {
                    const mm = Number(dots) / DOTS_PER_MM;
                    return mm >= 10 && mm <= MAX_WIDTH_MM;
                  })
                  .map(([dots, desc]) => (
                    <option key={dots} value={dots}>
                      {dots} dots · {(Number(dots) / DOTS_PER_MM).toFixed(1)} mm
                      {Number(dots) === headWidths.default ? ' (default)' : ''} — {desc}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-[#98a0ae]">Width (≤ {MAX_WIDTH_MM} mm)</span>
              <input
                type="number"
                min={10}
                max={MAX_WIDTH_MM}
                value={scene.label.w}
                onChange={(e) =>
                  onUpdateScene(
                    {
                      label: {
                        ...scene.label,
                        w: Math.max(10, Math.min(MAX_WIDTH_MM, Number(e.target.value) || 50)),
                      },
                    },
                    'Resize width'
                  )
                }
                className="studio-input font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#98a0ae]">Height (≤ {MAX_LABEL_HEIGHT_MM} mm)</span>
              <input
                type="number"
                min={10}
                max={MAX_LABEL_HEIGHT_MM}
                value={scene.label.h}
                onChange={(e) =>
                  onUpdateScene(
                    {
                      label: {
                        ...scene.label,
                        h: Math.max(10, Math.min(MAX_LABEL_HEIGHT_MM, Number(e.target.value) || 40)),
                      },
                    },
                    'Resize height'
                  )
                }
                className="studio-input font-mono tabular-nums"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={onTrimHeight}
            className="w-full py-1.5 px-3 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
          >
            <Scissors className="w-3.5 h-3.5" />
            Fit height to ink
          </button>

          <label className="flex items-center justify-between text-[11px] text-[#d5d9e2] cursor-pointer">
            <span>Bleed margin guide</span>
            <input
              type="checkbox"
              checked={scene.bleed}
              onChange={(e) => onUpdateScene({ bleed: e.target.checked })}
              className="accent-[#e85d2a]"
            />
          </label>
          <label
            className="flex items-center justify-between text-[11px] text-[#d5d9e2] cursor-pointer"
            title="Trim outer white margins and stretch artwork edge-to-edge across the full 1648-dot (206 B/row) print head"
          >
            <span>Borderless ({MAX_WIDTH_DOTS}d · {MAX_WIDTH_BYTES} B)</span>
            <input
              type="checkbox"
              checked={Boolean(scene.borderless)}
              onChange={(e) =>
                onUpdateScene(
                  {
                    borderless: e.target.checked,
                    ...(e.target.checked ? { bleed: false } : {}),
                  },
                  e.target.checked ? 'Enable borderless 1648d' : 'Disable borderless'
                )
              }
              className="accent-[#e85d2a]"
            />
          </label>
          {scene.borderless && (
            <p className="text-[9.5px] text-[#8e96a6] leading-snug">
              Trims outer white margins &amp; fills all 1648 dots (~206.2 mm physical head width).
            </p>
          )}
        </TreeSubsection>

        {/* Tree 2b: Roll Length Tracker */}
        <TreeSubsection
          title="Roll Length Tracker"
          badge={rollOverflow ? 'Doesn’t fit' : `${formatLengthMm(remainingMm)} left`}
          tone={rollOverflow ? 'danger' : 'default'}
          open={openTrees.roll}
          onToggle={() => toggleTree('roll')}
        >
          <RollLengthCard
            tracker={rollTracker}
            rollPresets={sheetPresets}
            showPresetSelector
            requiredLengthMm={requiredLengthMm}
            requiredLabel={`This print (${copies}×)`}
            onSelectRollPreset={onSelectRollPreset}
            onToggleResetOnApply={onToggleRollResetOnApply}
            onManualReset={onManualResetRoll}
            onChangeTotalLengthM={onChangeRollTotalLengthM}
          />
        </TreeSubsection>

        {/* Tree 2c: Sheet Presets */}
        <TreeSubsection
          title="Sheet Presets"
          badge={`${sheetPresets.length}`}
          open={openTrees.presets}
          onToggle={() => toggleTree('presets')}
        >
          <div className="flex items-center justify-end">
            <label
              className="flex items-center gap-1.5 text-[10px] text-[#98a0ae] cursor-pointer select-none"
              title="Reset tracked printed length to 0 when applying a roll preset"
            >
              <input
                type="checkbox"
                checked={rollTracker.resetOnApply}
                onChange={(e) => onToggleRollResetOnApply(e.target.checked)}
                className="accent-[#e85d2a]"
              />
              <span>Reset length on roll</span>
            </label>
          </div>

          <div className="space-y-1 max-h-[190px] overflow-y-auto pr-0.5">
            {sheetPresets.map((p) => {
              const isMatch =
                scene.label.w === p.w &&
                scene.label.h === p.h &&
                scene.density === p.density &&
                scene.speed === p.speed &&
                scene.dither === p.dither &&
                Boolean(scene.borderless) === Boolean(p.borderless);
              return (
                <div
                  key={p.id}
                  className={`px-2 py-1.5 rounded-md border flex items-center justify-between gap-1.5 transition-colors ${
                    isMatch
                      ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-white'
                      : 'bg-[#111214] border-[#262932] text-[#c5cbd6] hover:border-[#3b404d]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onApplySheetPreset(p)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-[11px] font-medium truncate">{p.name}</div>
                    <div className="text-[9px] font-mono tabular-nums text-[#7f8796]">
                      {p.w}×{p.h}mm{p.rollLengthM ? ` (${p.rollLengthM}m roll)` : ''} · D{p.density} S{p.speed} · {p.dither}
                    </div>
                  </button>
                  {!p.builtin && (
                    <button
                      type="button"
                      onClick={() => onDeleteSheetPreset(p.id)}
                      title="Delete saved preset"
                      className="p-1 rounded text-[#7f8796] hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSavePreset} className="flex gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current setup…"
              className="studio-input flex-1 text-[11px] py-1 min-w-0"
            />
            <button
              type="submit"
              disabled={!presetName.trim()}
              title="Save sheet preset"
              className="px-2 py-1 rounded bg-[#e85d2a] hover:bg-[#f26c3b] disabled:opacity-40 text-white flex items-center justify-center shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
            </button>
          </form>
        </TreeSubsection>
      </FoldableSection>

      {/* 3. Print Quality */}
      <FoldableSection
        title="Print Quality"
        icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
        badge={`D${scene.density} · S${scene.speed}`}
        tone={densitySpeedWarn || faintWarn ? 'warn' : 'default'}
        open={openSections.quality}
        onToggle={() => toggleSection('quality')}
      >
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Burn density</span>
            <span className="font-mono tabular-nums text-[#eceef2]">
              {scene.density} / {DENSITY_RANGE.max}
            </span>
          </div>
          <input
            type="range"
            min={DENSITY_RANGE.min}
            max={DENSITY_RANGE.max}
            value={scene.density}
            onChange={(e) => onUpdateQuality({ density: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Feed speed</span>
            <span className="font-mono tabular-nums text-[#eceef2]">
              {scene.speed} / {SPEED_RANGE.max}
            </span>
          </div>
          <input
            type="range"
            min={SPEED_RANGE.min}
            max={SPEED_RANGE.max}
            value={scene.speed}
            onChange={(e) => onUpdateQuality({ speed: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        {densitySpeedWarn && (
          <p className="text-[10.5px] text-amber-400">
            Slow feed + high density may bleed on coated thermal stock.
          </p>
        )}
        {faintWarn && (
          <p className="text-[10.5px] text-amber-400">
            Fast feed + low density may print faint.
          </p>
        )}

        <div className="pt-2 border-t border-[#262932] space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#98a0ae]">Export DPI (PDF / PNG / GS v 0)</span>
            <span className="font-mono tabular-nums text-[#eceef2]">
              {exportInfo.effectiveDpi} DPI
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {EXPORT_DPI_OPTIONS.map((dpi) => (
              <button
                key={dpi}
                type="button"
                onClick={() => onChangeExportDpi(dpi)}
                className={`py-1 rounded text-[10.5px] font-mono tabular-nums border transition-colors ${
                  exportDpi === dpi
                    ? 'bg-[#e85d2a]/20 border-[#e85d2a]/70 text-white font-semibold'
                    : 'bg-[#111214] border-[#262932] text-[#98a0ae] hover:text-white hover:border-[#3b404d]'
                }`}
              >
                {dpi}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-2 text-[10.5px] text-[#98a0ae]">
            <span>Custom DPI</span>
            <input
              type="number"
              min={100}
              max={2400}
              step={1}
              value={exportDpi}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 100 && n <= 2400) {
                  onChangeExportDpi(n);
                }
              }}
              className="studio-input w-20 py-0.5 text-right font-mono tabular-nums text-[11px]"
            />
          </label>
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#7f8796]">
            <span>
              Export: {exportInfo.widthPx}×{exportInfo.heightPx} px{splitEnabled ? '/strip' : ''} · {Math.ceil(exportInfo.widthPx / 8)} B/row
            </span>
            <span>{exportInfo.megapixels.toFixed(1)} MP</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#98a0ae]">
            <span>
              Direct print: {directPrintW}×{directPrintH}d · {directPrintBytes} B{splitEnabled ? '/strip' : ''}
            </span>
            <span>{scene.borderless && !splitEnabled ? 'Borderless' : `${nativeDpi} DPI`}</span>
          </div>
          {exportInfo.downscaled && (
            <p className="text-[10px] text-amber-400">
              Capped to {exportInfo.effectiveDpi} DPI by the browser 64 MP canvas limit.
            </p>
          )}
          <p className="text-[9.5px] text-[#7f8796] leading-snug">
            Controls PDF, PNG/ZIP, and GS v 0 file exports only. Direct thermal print always uses native {nativeDpi} DPI (1:1 physical scale).
          </p>
        </div>
      </FoldableSection>

      {/* 4. Layout & Multi-Page (Tree) */}
      <FoldableSection
        title="Layout & Multi-Page"
        icon={<Grid2x2 className="w-3.5 h-3.5" />}
        badge={layoutBadge}
        tone={splitEnabled && splitPlan.exceedsRollLimit ? 'warn' : 'default'}
        open={openSections.layout}
        onToggle={() => toggleSection('layout')}
      >
        {/* Tree 4a: Split Print */}
        <TreeSubsection
          title="Split Print"
          badge={splitEnabled ? `${splitCount}×` : 'Off'}
          tone={splitEnabled && splitPlan.exceedsRollLimit ? 'warn' : 'default'}
          open={openTrees.split}
          onToggle={() => toggleTree('split')}
        >
          <PrintSplitSection
            bare
            enabled={splitEnabled}
            splitCount={Math.max(2, splitCount)}
            pageWidthMm={pageWidthMm}
            copies={copies}
            plan={splitPlan}
            downscaled={downscaled}
            onToggleEnabled={onToggleSplitEnabled}
            onChangeSplitCount={onChangeSplitCount}
            onChangePageWidthMm={onChangePageWidthMm}
          />
        </TreeSubsection>

        {/* Tree 4b: N-up Sheet Grid */}
        <TreeSubsection
          title="N-up Sheet Grid"
          badge={scene.nup.enabled ? `${scene.nup.cols}×${scene.nup.rows}` : 'Off'}
          open={openTrees.nup}
          onToggle={() => toggleTree('nup')}
        >
          <label className="flex items-center justify-between text-[11px] text-[#eceef2] cursor-pointer">
            <span>Enable N-up layout</span>
            <input
              type="checkbox"
              checked={scene.nup.enabled}
              onChange={(e) =>
                onUpdateScene(
                  { nup: { ...scene.nup, enabled: e.target.checked } },
                  'Toggle N-up'
                )
              }
              className="accent-[#e85d2a]"
            />
          </label>
          {scene.nup.enabled && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Cols</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={scene.nup.cols}
                    onChange={(e) =>
                      onUpdateScene({
                        nup: {
                          ...scene.nup,
                          cols: Math.max(1, Math.min(4, Number(e.target.value) || 1)),
                        },
                      })
                    }
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={scene.nup.rows}
                    onChange={(e) =>
                      onUpdateScene({
                        nup: {
                          ...scene.nup,
                          rows: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                        },
                      })
                    }
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Tile W (mm)</span>
                  <input
                    type="number"
                    min={8}
                    max={MAX_WIDTH_MM}
                    value={scene.nup.tileW}
                    onChange={(e) =>
                      onUpdateScene({
                        nup: {
                          ...scene.nup,
                          tileW: Math.max(8, Math.min(MAX_WIDTH_MM, Number(e.target.value) || 16)),
                        },
                      })
                    }
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Tile H (mm)</span>
                  <input
                    type="number"
                    min={8}
                    max={MAX_LABEL_HEIGHT_MM}
                    value={scene.nup.tileH}
                    onChange={(e) =>
                      onUpdateScene({
                        nup: {
                          ...scene.nup,
                          tileH: Math.max(
                            8,
                            Math.min(MAX_LABEL_HEIGHT_MM, Number(e.target.value) || 20)
                          ),
                        },
                      })
                    }
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-[#d5d9e2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scene.nup.cutLines}
                    onChange={(e) =>
                      onUpdateScene({ nup: { ...scene.nup, cutLines: e.target.checked } })
                    }
                    className="accent-[#e85d2a]"
                  />
                  Cut lines
                </label>
                <label className="flex items-center gap-1.5 text-[10px] text-[#98a0ae]">
                  Gutter
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={8}
                    value={scene.nup.gutterMm}
                    onChange={(e) =>
                      onUpdateScene({
                        nup: {
                          ...scene.nup,
                          gutterMm: Math.max(0, Math.min(8, Number(e.target.value) || 0)),
                        },
                      })
                    }
                    className="studio-input w-14 py-0.5 font-mono tabular-nums"
                  />
                </label>
              </div>
            </div>
          )}
        </TreeSubsection>
      </FoldableSection>
    </aside>
  );
};
