import React from 'react';
import {
  Barcode,
  Circle,
  FileText,
  Hash,
  Image as ImageIcon,
  Minus,
  PenTool,
  Ruler,
  Sparkles,
  Square,
  Type,
} from 'lucide-react';

export type AddElementKind =
  | 'text'
  | 'counter'
  | 'barcode'
  | 'qr'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'markdown'
  | 'svg'
  | 'ruler';

export interface SidebarAddTabProps {
  onAddElement: (kind: AddElementKind) => void;
  onUploadImage: (file: File) => void;
  onUploadSvgFile?: (file: File) => void;
  onUploadMarkdownFile?: (file: File) => void;
  onInsertSamplePhoto: () => void;
}

export const SidebarAddTab: React.FC<SidebarAddTabProps> = ({
  onAddElement,
  onUploadImage,
  onUploadSvgFile,
  onUploadMarkdownFile,
  onInsertSamplePhoto,
}) => {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[#98a0ae]">Elements</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAddElement('text')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <Type className="w-4 h-4 text-[#eceef2]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Text</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('counter')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <Hash className="w-4 h-4 text-[#e85d2a]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Counter</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('barcode')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <Barcode className="w-4 h-4 text-[#eceef2]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Barcode</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('qr')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#eceef2]" />
            <span className="text-[12px] font-medium text-[#eceef2]">QR Code</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('markdown')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <FileText className="w-4 h-4 text-[#e85d2a]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Markdown</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('svg')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors"
          >
            <PenTool className="w-4 h-4 text-[#e85d2a]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Vector SVG</span>
          </button>
          <button
            type="button"
            onClick={() => onAddElement('ruler')}
            className="p-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-start gap-1.5 text-left transition-colors col-span-2"
          >
            <Ruler className="w-4 h-4 text-[#e85d2a]" />
            <span className="text-[12px] font-medium text-[#eceef2]">Ruler (cm / in / pt / px)</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[#98a0ae]">Shapes</div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onAddElement('line')}
            className="min-h-[54px] py-2.5 px-2 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-center justify-center gap-1.5 text-[11.5px] text-[#d5d9e2]"
          >
            <Minus className="w-4 h-4" /> Line
          </button>
          <button
            type="button"
            onClick={() => onAddElement('rect')}
            className="min-h-[54px] py-2.5 px-2 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-center justify-center gap-1.5 text-[11.5px] text-[#d5d9e2]"
          >
            <Square className="w-4 h-4" /> Rect
          </button>
          <button
            type="button"
            onClick={() => onAddElement('ellipse')}
            className="min-h-[54px] py-2.5 px-2 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex flex-col items-center justify-center gap-1.5 text-[11.5px] text-[#d5d9e2]"
          >
            <Circle className="w-4 h-4" /> Oval
          </button>
        </div>
      </div>

      <div className="space-y-2 pt-3 border-t border-[#292c34]">
        <div className="text-[11px] font-medium text-[#98a0ae]">Raster Image</div>
        <label className="w-full py-2.5 px-3 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] flex items-center justify-center gap-2 text-[12px] font-medium text-[#eceef2] cursor-pointer transition-colors">
          <ImageIcon className="w-4 h-4 text-[#e85d2a]" />
          Upload image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadImage(file);
              e.target.value = '';
            }}
          />
        </label>
        <button
          type="button"
          onClick={onInsertSamplePhoto}
          className="w-full py-2 px-3 rounded-lg bg-[#111214] hover:bg-[#1e2026] border border-dashed border-[#343844] text-[11px] text-[#98a0ae] hover:text-[#eceef2] transition-colors"
        >
          Insert tonal calibration photo
        </button>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {onUploadSvgFile && (
            <label className="min-h-[40px] py-2 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5 cursor-pointer">
              <PenTool className="w-3.5 h-3.5 text-[#e85d2a]" />
              .svg file
              <input
                type="file"
                accept=".svg,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadSvgFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          )}
          {onUploadMarkdownFile && (
            <label className="min-h-[40px] py-2 px-2.5 rounded-lg bg-[#1e2026] hover:bg-[#272a33] border border-[#2b2e37] text-[11.5px] text-[#d5d9e2] flex items-center justify-center gap-1.5 cursor-pointer">
              <FileText className="w-3.5 h-3.5 text-[#e85d2a]" />
              .md / .txt
              <input
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadMarkdownFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>

        <p className="text-[10px] text-[#7f8796] leading-snug">
          Images and fonts deduplicate on the server via SHA-256. Markdown and SVG rasterize cleanly at exact head DPI.
        </p>
      </div>
    </div>
  );
};
