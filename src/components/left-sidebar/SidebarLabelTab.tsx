import React from 'react';
import { Database, Scissors } from 'lucide-react';
import type { DitherMode, LabelScene, ServerAssetRecord } from '../../types/studio';
import { DOTS_PER_MM, MAX_WIDTH_BYTES, MAX_WIDTH_DOTS } from '../../types/studio';
import { DITHER_MODELS } from '../../engine/thermal/dithering';
import {
  DENSITY_RANGE,
  LABEL_HEIGHT_RANGE,
  LABEL_PRESETS,
  LABEL_WIDTH_RANGE,
  NUP_BOUNDS,
  SPEED_RANGE,
} from './sidebarConfig';

export interface SidebarLabelTabProps {
  scene: LabelScene;
  serverAssets: ServerAssetRecord[];
  unreferencedAssetCount: number;
  onUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  onTrimHeight: () => void;
  onUploadFontFile?: (file: File) => void;
  onRunAssetGc?: () => void;
}

export const SidebarLabelTab: React.FC<SidebarLabelTabProps> = ({
  scene,
  serverAssets,
  unreferencedAssetCount,
  onUpdateScene,
  onTrimHeight,
  onUploadFontFile,
  onRunAssetGc,
}) => {
  const densitySpeedWarn = scene.density >= 8 && scene.speed <= 2;
  const faintWarn = scene.density <= 3 && scene.speed >= 4;
  const rawWDots = Math.round(scene.label.w * DOTS_PER_MM);
  const rawHDots = Math.round(scene.label.h * DOTS_PER_MM);
  const printWDots = scene.borderless ? MAX_WIDTH_DOTS : Math.min(MAX_WIDTH_DOTS, rawWDots);
  const printHDots =
    rawWDots > 0 && printWDots !== rawWDots
      ? Math.max(16, Math.round(rawHDots * (printWDots / rawWDots)))
      : rawHDots;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#eceef2]">Dimensions</span>
          <span className="text-[10px] font-mono tabular-nums text-[#7f8796]">
            {printWDots}×{printHDots}d · {Math.ceil(printWDots / 8)} B
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Width (max {LABEL_WIDTH_RANGE.max} mm)</span>
            <span className="font-mono tabular-nums text-[#eceef2]">{scene.label.w} mm</span>
          </div>
          <input
            type="range"
            min={LABEL_WIDTH_RANGE.min}
            max={LABEL_WIDTH_RANGE.max}
            step={LABEL_WIDTH_RANGE.step}
            value={scene.label.w}
            onChange={(e) => onUpdateScene({ label: { ...scene.label, w: Number(e.target.value) } })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Height</span>
            <span className="font-mono tabular-nums text-[#eceef2]">{scene.label.h} mm</span>
          </div>
          <input
            type="range"
            min={LABEL_HEIGHT_RANGE.min}
            max={LABEL_HEIGHT_RANGE.max}
            step={LABEL_HEIGHT_RANGE.step}
            value={scene.label.h}
            onChange={(e) => onUpdateScene({ label: { ...scene.label, h: Number(e.target.value) } })}
            className="w-full studio-slider"
          />
        </div>

        <button
          type="button"
          onClick={onTrimHeight}
          className="w-full min-h-[38px] py-2 px-3 rounded-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5"
        >
          <Scissors className="w-3.5 h-3.5" />
          Fit height to ink
        </button>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          {LABEL_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() =>
                onUpdateScene(
                  {
                    label: { w: p.w, h: p.h },
                    borderless: Boolean(p.borderless),
                    ...(p.borderless ? { bleed: false } : {}),
                  },
                  `Preset ${p.label}`
                )
              }
              className="min-h-[36px] py-1.5 px-1.5 rounded-md bg-[#111214] hover:bg-[#1e2026] border border-[#262932] text-[11px] font-mono text-[#98a0ae] hover:text-[#eceef2] truncate"
            >
              {p.label.includes('mm') ? p.label : `${p.label} mm`}
            </button>
          ))}
        </div>
        {rawWDots > MAX_WIDTH_DOTS && !scene.borderless && (
          <p className="text-[10px] text-[#8e96a6] leading-snug">
            Print width is safely fit to {MAX_WIDTH_DOTS} dots ({MAX_WIDTH_BYTES} B/row max for 216 mm head).
          </p>
        )}
      </div>

      {/* Print Quality (FR-1 Density + FR-11 Speed) */}
      <div className="space-y-3 pt-4 border-t border-[#292c34]">
        <div className="text-[12px] font-medium text-[#eceef2]">Print Quality</div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Burn density</span>
            <span className="font-mono tabular-nums text-[#eceef2]">{scene.density} / {DENSITY_RANGE.max}</span>
          </div>
          <input
            type="range"
            min={DENSITY_RANGE.min}
            max={DENSITY_RANGE.max}
            value={scene.density}
            onChange={(e) => onUpdateScene({ density: Number(e.target.value) })}
            className="w-full studio-slider"
          />
          <div className="flex justify-between text-[9px] text-[#7f8796]">
            <span>Lighter</span>
            <span>Heavier burn</span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#98a0ae]">Feed speed</span>
            <span className="font-mono tabular-nums text-[#eceef2]">{scene.speed} / {SPEED_RANGE.max}</span>
          </div>
          <input
            type="range"
            min={SPEED_RANGE.min}
            max={SPEED_RANGE.max}
            value={scene.speed}
            onChange={(e) => onUpdateScene({ speed: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        {densitySpeedWarn && (
          <p className="text-[11px] text-amber-400 leading-snug">
            Slow feed + high density may bleed on thermal stock.
          </p>
        )}
        {faintWarn && (
          <p className="text-[11px] text-amber-400 leading-snug">
            Fast feed + low density may print faint.
          </p>
        )}

        <div className="space-y-1.5 pt-1 text-[12px]">
          <label className="block space-y-1 text-[#d5d9e2]">
            <span className="text-[11px] text-[#98a0ae]">Default dither model</span>
            <select
              value={scene.dither}
              onChange={(e) => onUpdateScene({ dither: e.target.value as DitherMode }, 'Change dither model')}
              className="studio-input text-[11.5px]"
            >
              {DITHER_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center justify-between text-[#d5d9e2] cursor-pointer">
            <span>Bleed margin guide</span>
            <input
              type="checkbox"
              checked={scene.bleed}
              onChange={(e) => onUpdateScene({ bleed: e.target.checked })}
              className="accent-[#e85d2a]"
            />
          </label>
          <label
            className="flex items-center justify-between text-[#d5d9e2] cursor-pointer"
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
            <p className="text-[10px] text-[#8e96a6] leading-snug">
              Trims outer white margins &amp; fills all 1648 dots (~206.2 mm max physical head width).
            </p>
          )}
        </div>
      </div>

      {/* FR-4 N-Up Multi-Label Sheet */}
      <div className="space-y-3 pt-4 border-t border-[#292c34]">
        <label className="flex items-center justify-between text-[12px] font-medium text-[#eceef2] cursor-pointer">
          <span>N-up sheet layout</span>
          <input
            type="checkbox"
            checked={scene.nup.enabled}
            onChange={(e) => onUpdateScene({ nup: { ...scene.nup, enabled: e.target.checked } }, 'Toggle N-up')}
            className="accent-[#e85d2a]"
          />
        </label>

        {scene.nup.enabled && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#98a0ae]">Cols</span>
                <input
                  type="number"
                  min={NUP_BOUNDS.cols.min}
                  max={NUP_BOUNDS.cols.max}
                  value={scene.nup.cols}
                  onChange={(e) =>
                    onUpdateScene({
                      nup: {
                        ...scene.nup,
                        cols: Math.max(
                          NUP_BOUNDS.cols.min,
                          Math.min(NUP_BOUNDS.cols.max, Number(e.target.value) || NUP_BOUNDS.cols.fallback)
                        ),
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
                  min={NUP_BOUNDS.rows.min}
                  max={NUP_BOUNDS.rows.max}
                  value={scene.nup.rows}
                  onChange={(e) =>
                    onUpdateScene({
                      nup: {
                        ...scene.nup,
                        rows: Math.max(
                          NUP_BOUNDS.rows.min,
                          Math.min(NUP_BOUNDS.rows.max, Number(e.target.value) || NUP_BOUNDS.rows.fallback)
                        ),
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
                  min={NUP_BOUNDS.tileW.min}
                  max={NUP_BOUNDS.tileW.max}
                  value={scene.nup.tileW}
                  onChange={(e) =>
                    onUpdateScene({
                      nup: {
                        ...scene.nup,
                        tileW: Math.max(
                          NUP_BOUNDS.tileW.min,
                          Math.min(NUP_BOUNDS.tileW.max, Number(e.target.value) || NUP_BOUNDS.tileW.fallback)
                        ),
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
                  min={NUP_BOUNDS.tileH.min}
                  max={NUP_BOUNDS.tileH.max}
                  value={scene.nup.tileH}
                  onChange={(e) =>
                    onUpdateScene({
                      nup: {
                        ...scene.nup,
                        tileH: Math.max(
                          NUP_BOUNDS.tileH.min,
                          Math.min(NUP_BOUNDS.tileH.max, Number(e.target.value) || NUP_BOUNDS.tileH.fallback)
                        ),
                      },
                    })
                  }
                  className="studio-input font-mono tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[10px] text-[#98a0ae]">Gutter (mm)</span>
              <input
                type="number"
                step={NUP_BOUNDS.gutterMm.step}
                min={NUP_BOUNDS.gutterMm.min}
                max={NUP_BOUNDS.gutterMm.max}
                value={scene.nup.gutterMm}
                onChange={(e) =>
                  onUpdateScene({
                    nup: {
                      ...scene.nup,
                      gutterMm: Math.max(
                        NUP_BOUNDS.gutterMm.min,
                        Math.min(NUP_BOUNDS.gutterMm.max, Number(e.target.value) || NUP_BOUNDS.gutterMm.fallback)
                      ),
                    },
                  })
                }
                className="studio-input font-mono tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 text-[12px] text-[#d5d9e2] cursor-pointer">
              <input
                type="checkbox"
                checked={scene.nup.cutLines}
                onChange={(e) => onUpdateScene({ nup: { ...scene.nup, cutLines: e.target.checked } })}
                className="accent-[#e85d2a]"
              />
              Dashed cut lines
            </label>
          </div>
        )}
      </div>

      {/* Server Asset Store & Garbage Collection (§5) */}
      <div className="space-y-2.5 pt-4 border-t border-[#292c34]">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#eceef2] flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-[#e85d2a]" /> Server Assets
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#7f8796]">
            {serverAssets.length} stored
          </span>
        </div>
        <div className="flex justify-between text-[11px] text-[#98a0ae]">
          <span>Images / Fonts</span>
          <span className="font-mono text-[#eceef2]">
            {serverAssets.filter((a) => a.kind === 'image').length} / {serverAssets.filter((a) => a.kind === 'font').length}
          </span>
        </div>
        {onUploadFontFile && (
          <label className="w-full py-1.5 px-2.5 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#eceef2] flex items-center justify-center gap-1.5 cursor-pointer">
            Upload font (.ttf / .otf / .woff2)
            <input
              type="file"
              accept=".ttf,.otf,.woff2"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadFontFile(f);
                e.target.value = '';
              }}
            />
          </label>
        )}
        {onRunAssetGc && (
          <button
            type="button"
            onClick={onRunAssetGc}
            className="w-full py-1.5 px-2.5 rounded-md bg-[#111214] hover:bg-[#1e2026] border border-[#292c34] text-[11px] text-[#98a0ae] hover:text-[#eceef2] flex items-center justify-between"
          >
            <span>Clean unused assets</span>
            <span className="font-mono text-[10px] text-[#e85d2a]">{unreferencedAssetCount}</span>
          </button>
        )}
      </div>
    </div>
  );
};
