import React from 'react';
import { Database, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type { FontRef, ServerAssetRecord } from '../../../types/studio';

export interface AssetsManagerCardProps {
  serverAssets: ServerAssetRecord[];
  unreferencedAssetCount: number;
  onUploadFont: (file: File) => Promise<FontRef | null>;
  onUploadImage: (file: File) => Promise<void>;
  onRunAssetGc: () => void;
}

export const AssetsManagerCard: React.FC<AssetsManagerCardProps> = ({
  serverAssets,
  unreferencedAssetCount,
  onUploadFont,
  onUploadImage,
  onRunAssetGc,
}) => {
  const imageCount = serverAssets.filter((a) => a.kind === 'image').length;
  const fontCount = serverAssets.filter((a) => a.kind === 'font').length;

  return (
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
  );
};
