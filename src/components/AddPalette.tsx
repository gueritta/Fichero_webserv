import React from 'react';
import {
  Barcode,
  Circle,
  FileText,
  Hash,
  Image as ImageIcon,
  Minus,
  PenTool,
  QrCode,
  Ruler,
  Square,
  Type,
  X,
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

interface AddPaletteProps {
  onAddElement: (kind: AddElementKind) => void;
  onUploadImage: (file: File) => void;
  onUploadSvgFile: (file: File) => void;
  onUploadMarkdownFile: (file: File) => void;
  onInsertSamplePhoto?: () => void;
  onClose?: () => void;
  isSheet?: boolean;
}

type MenuItem =
  | {
      id: string;
      label: string;
      hint: string;
      icon: React.ComponentType<{ className?: string }>;
      mode: 'add';
      kind: AddElementKind;
    }
  | {
      id: string;
      label: string;
      hint: string;
      icon: React.ComponentType<{ className?: string }>;
      mode: 'file';
      accept: string;
      onFile: 'image' | 'markdown' | 'svg';
    };

const MENU_ITEMS: MenuItem[] = [
  { id: 'text', label: 'Text', hint: 'Static copy', icon: Type, mode: 'add', kind: 'text' },
  { id: 'counter', label: 'Counter', hint: 'Serial / date', icon: Hash, mode: 'add', kind: 'counter' },
  { id: 'barcode', label: 'Barcode', hint: '1D symbology', icon: Barcode, mode: 'add', kind: 'barcode' },
  { id: 'qr', label: 'QR Code', hint: '2D scannable', icon: QrCode, mode: 'add', kind: 'qr' },
  { id: 'image', label: 'Image', hint: 'Load image file', icon: ImageIcon, mode: 'file', accept: 'image/*', onFile: 'image' },
  { id: 'markdown', label: 'Markdown', hint: 'Load .md / .txt', icon: FileText, mode: 'file', accept: '.md,.txt,text/markdown,text/plain', onFile: 'markdown' },
  { id: 'svg', label: 'SVG', hint: 'Load .svg file', icon: PenTool, mode: 'file', accept: '.svg,image/svg+xml', onFile: 'svg' },
  { id: 'line', label: 'Line', hint: 'Divider stroke', icon: Minus, mode: 'add', kind: 'line' },
  { id: 'rect', label: 'Rect', hint: 'Box / border', icon: Square, mode: 'add', kind: 'rect' },
  { id: 'ellipse', label: 'Oval', hint: 'Circle / ellipse', icon: Circle, mode: 'add', kind: 'ellipse' },
  { id: 'ruler', label: 'Ruler', hint: 'cm / in / pt / px', icon: Ruler, mode: 'add', kind: 'ruler' },
];

const ITEM_CLASS =
  'group p-2.5 min-h-[54px] rounded-xl bg-[#1e2026] hover:bg-[#262932] border border-[#2b2e37] hover:border-[#3a3f4c] flex items-center gap-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e85d2a] cursor-pointer';

export const AddPalette: React.FC<AddPaletteProps> = ({
  onAddElement,
  onUploadImage,
  onUploadSvgFile,
  onUploadMarkdownFile,
  onClose,
  isSheet = false,
}) => {
  const handleFile = (target: 'image' | 'markdown' | 'svg', file: File) => {
    if (target === 'image') onUploadImage(file);
    else if (target === 'markdown') onUploadMarkdownFile(file);
    else onUploadSvgFile(file);
  };

  return (
    <div
      role="menu"
      aria-label="Add element menu"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && onClose) {
          e.stopPropagation();
          onClose();
        }
      }}
      className={
        isSheet
          ? 'w-full flex-1 overflow-y-auto p-4 bg-[#17181c]'
          : 'w-[316px] max-h-[calc(100dvh-110px)] overflow-y-auto rounded-xl border border-[#2f333d] bg-[#17181c] shadow-2xl p-3 space-y-2.5'
      }
    >
      {!isSheet && onClose && (
        <div className="flex items-center justify-between pb-2 border-b border-[#262932]">
          <span className="text-[13px] font-semibold text-[#eceef2]">Add Element</span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#8e96a6] hover:text-white hover:bg-[#262932] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e85d2a]"
            aria-label="Close Add menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          const inner = (
            <>
              <span className="w-9 h-9 rounded-lg bg-[#14161a] border border-[#292c34] flex items-center justify-center shrink-0 text-[#b8bfcc] group-hover:text-[#e85d2a] group-hover:border-[#e85d2a]/40 transition-colors">
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-[#eceef2] leading-tight">
                  {item.label}
                </span>
                <span className="block text-[10.5px] text-[#7f8796] leading-tight truncate">
                  {item.hint}
                </span>
              </span>
            </>
          );

          if (item.mode === 'file') {
            return (
              <label key={item.id} role="menuitem" title={item.hint} className={ITEM_CLASS}>
                {inner}
                <input
                  type="file"
                  accept={item.accept}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(item.onFile, f);
                    e.target.value = '';
                  }}
                />
              </label>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => onAddElement(item.kind)}
              className={ITEM_CLASS}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
};
