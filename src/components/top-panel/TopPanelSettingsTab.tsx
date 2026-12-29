import React from 'react';
import {
  Bug,
  Database,
  Image as ImageIcon,
  Monitor,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DitherMode,
  FontRef,
  PreviewQuality,
  ServerAssetRecord,
} from '../../types/studio';
import { DITHER_MODELS } from '../../engine/thermal/dithering';
import { PREVIEW_QUALITY_PRESETS } from '../../utils/storage';

export interface TopPanelSettingsTabProps {
  defaultDither: DitherMode;
  sceneDither: DitherMode;
  previewQuality: PreviewQuality;
  debugMode: boolean;
  serverAssets: ServerAssetRecord[];
  unreferencedAssetCount: number;
  onChangeDefaultDither: (mode: DitherMode) => void;
  onChangePreviewQuality: (quality: PreviewQuality) => void;
  onChangeDebugMode: (enabled: boolean) => void;
  onUploadFont: (file: File) => Promise<FontRef | null>;
  onUploadImage: (file: File) => Promise<void>;
  onRunAssetGc: () => void;
}

export const TopPanelSettingsTab: React.FC<TopPanelSettingsTabProps> = ({
  defaultDither,
  sceneDither,
  previewQuality,
  debugMode,
  serverAssets,
  unreferencedAssetCount,
  onChangeDefaultDither,
  onChangePreviewQuality,
  onChangeDebugMode,
  onUploadFont,
  onUploadImage,
  onRunAssetGc,
}) => {
  const imageCount = serverAssets.filter((a) => a.kind === 'image').length;
  const fontCount = serverAssets.filter((a) => a.kind === 'font').length;
  const selectedMeta = DITHER_MODELS.find((m) => m.id === defaultDither);
  const differsFromScene = sceneDither !== defaultDither;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 bg-[#141519]">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="pb-2 border-b border-[#23262e]">
          <h2 className="text-[14px] font-semibold text-[#eceef2]">Software Settings</h2>
          <p className="text-[11.5px] text-[#8e96a6] mt-0.5">
            Global studio defaults and stored asset management.
          </p>
        </div>

        {/* Imaging & Dithering */}
        <section className="rounded-xl bg-[#1c1e24] border border-[#292c34] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#e85d2a] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Imaging &amp; Dithering</h3>
              <p className="text-[11px] text-[#8e96a6]">
                Default halftone / dithering algorithm for labels and elements set to inherit.
              </p>
            </div>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#c5cbd6] font-medium">Default dither model</span>
              {differsFromScene && (
                <span className="text-[10px] font-mono text-amber-400">
                  Active label uses {sceneDither}
                </span>
              )}
            </div>
            <select
              value={defaultDither}
              onChange={(e) => onChangeDefaultDither(e.target.value as DitherMode)}
              className="studio-input text-[12px]"
            >
              {DITHER_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.shortDesc}
                </option>
              ))}
            </select>
          </label>

          {selectedMeta && (
            <div className="rounded-lg bg-[#111214] border border-[#262932] px-3 py-2 text-[11px] text-[#98a0ae]">
              <span className="text-[#eceef2] font-medium">{selectedMeta.label}:</span>{' '}
              {selectedMeta.shortDesc}. Individual images and SVGs can still override this model
              in the Inspector.
            </div>
          )}
        </section>

        {/* Workspace Preview Quality */}
        <section className="rounded-xl bg-[#1c1e24] border border-[#292c34] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[#e85d2a] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[12.5px] font-semibold text-[#eceef2]">
                Workspace Preview Quality
              </h3>
              <p className="text-[11px] text-[#8e96a6]">
                Resolution of the live on-canvas thermal ink preview (does not reduce export or print DPI).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PREVIEW_QUALITY_PRESETS.map((opt) => {
              const active = previewQuality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePreviewQuality(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#e85d2a]/15 border-[#e85d2a]/70 text-white'
                      : 'bg-[#111214] border-[#262932] text-[#c5cbd6] hover:border-[#3b404d]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12px] font-semibold">{opt.label}</span>
                    <span className="text-[10px] font-mono tabular-nums text-[#98a0ae]">
                      ~{opt.approxDpi}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[#7f8796] mt-0.5">
                    {opt.settledScale}× settled
                  </div>
                  <div className="text-[10px] text-[#8e96a6] mt-1 leading-tight">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Assets & Fonts */}
        <section className="rounded-xl bg-[#1c1e24] border border-[#292c34] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-[#e85d2a] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Assets &amp; Fonts</h3>
                <p className="text-[11px] text-[#8e96a6]">
                  Upload fonts or images to studio storage and prune unused files.
                </p>
              </div>
            </div>
            <span className="text-[10.5px] font-mono tabular-nums text-[#98a0ae] shrink-0">
              {serverAssets.length} stored
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-[#111214] border border-[#262932] px-3 py-2">
              <div className="text-[10px] text-[#7f8796]">Images</div>
              <div className="text-[14px] font-mono tabular-nums font-semibold text-[#eceef2] mt-0.5">
                {imageCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#111214] border border-[#262932] px-3 py-2">
              <div className="text-[10px] text-[#7f8796]">Fonts</div>
              <div className="text-[14px] font-mono tabular-nums font-semibold text-[#eceef2] mt-0.5">
                {fontCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#111214] border border-[#262932] px-3 py-2">
              <div className="text-[10px] text-[#7f8796]">Unused</div>
              <div
                className={`text-[14px] font-mono tabular-nums font-semibold mt-0.5 ${
                  unreferencedAssetCount > 0 ? 'text-[#e85d2a]' : 'text-[#eceef2]'
                }`}
              >
                {unreferencedAssetCount}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="min-h-[40px] px-3 py-2 rounded-lg bg-[#242731] hover:bg-[#2d313d] border border-[#343844] text-[12px] font-medium text-[#eceef2] flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Upload font (.ttf / .otf / .woff2)</span>
              <input
                type="file"
                accept=".ttf,.otf,.woff2"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onUploadFont(f);
                  e.target.value = '';
                }}
              />
            </label>

            <label className="min-h-[40px] px-3 py-2 rounded-lg bg-[#242731] hover:bg-[#2d313d] border border-[#343844] text-[12px] font-medium text-[#eceef2] flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Upload image to canvas</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onUploadImage(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={onRunAssetGc}
            className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-[#111214] hover:bg-[#1e2026] border border-[#292c34] text-[11.5px] text-[#c5cbd6] hover:text-white flex items-center justify-between gap-2 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5 text-[#8e96a6]" />
              Clean unused assets
            </span>
            <span className="font-mono text-[11px] text-[#e85d2a]">
              {unreferencedAssetCount} unused
            </span>
          </button>
        </section>

        {/* Debug Mode */}
        <section
          className={`rounded-xl border p-4 space-y-3 transition-colors ${
            debugMode
              ? 'bg-amber-500/10 border-amber-500/45'
              : 'bg-[#1c1e24] border-[#292c34]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Bug
                className={`w-4 h-4 shrink-0 ${
                  debugMode ? 'text-amber-300' : 'text-[#8e96a6]'
                }`}
              />
              <div className="min-w-0">
                <h3 className="text-[12.5px] font-semibold text-[#eceef2]">
                  Debug Mode
                </h3>
                <p className="text-[11px] text-[#8e96a6]">
                  Display all menus, sub-tabs, print states, and conditional items regardless of connection or job context.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={debugMode}
              onClick={() => onChangeDebugMode(!debugMode)}
              className={`shrink-0 min-h-[34px] px-3.5 rounded-full text-[11.5px] font-mono font-semibold border transition-colors ${
                debugMode
                  ? 'bg-amber-400 text-[#111214] border-amber-200'
                  : 'bg-[#111214] text-[#98a0ae] border-[#343844] hover:text-white hover:border-[#4c5264]'
              }`}
            >
              {debugMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
