import React, { useRef, useState } from 'react';
import { Columns, Copy, Download, MoreHorizontal, Tag, Upload } from 'lucide-react';
import { AnchoredPopover } from '../../components/shell/AnchoredPopover';

export interface MarkdownStudioToolbarProps {
  convertEnabled: boolean;
  desktopSplit: boolean;
  onImportFile: (file: File) => void;
  onToggleConvert: () => void;
  onToggleDesktopSplit: () => void;
  onCopyHtml: () => void;
  onDownloadHtml: () => void;
  onPushToLabel: () => void;
}

export const MarkdownStudioToolbar: React.FC<MarkdownStudioToolbarProps> = ({
  convertEnabled,
  desktopSplit,
  onImportFile,
  onToggleConvert,
  onToggleDesktopSplit,
  onCopyHtml,
  onDownloadHtml,
  onPushToLabel,
}) => {
  const [toolbarMoreOpen, setToolbarMoreOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarMoreRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="h-11 shrink-0 px-3 lg:px-4 border-b border-[#23262e] bg-[#141519] flex items-center justify-between gap-2 relative z-20">
      <div className="flex items-center gap-1.5 min-w-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.txt,text/markdown,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[34px] px-2.5 py-1.5 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[12px] text-[#eceef2] flex items-center gap-1.5 whitespace-nowrap"
        >
          <Upload className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
          <span>Import</span>
          <span className="hidden sm:inline">.md/.txt</span>
        </button>

        <button
          type="button"
          onClick={onToggleConvert}
          className={`hidden sm:inline-flex min-h-[34px] px-2.5 py-1.5 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors items-center ${
            convertEnabled
              ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60 text-[#f5b49b]'
              : 'bg-[#1e2026] border-[#2f333d] text-[#98a0ae]'
          }`}
        >
          {convertEnabled ? 'Markdown: On' : 'Plain Text'}
        </button>

        <button
          type="button"
          onClick={onToggleDesktopSplit}
          className="hidden lg:flex min-h-[34px] px-2 py-1.5 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] items-center gap-1 whitespace-nowrap"
        >
          <Columns className="w-3.5 h-3.5" />
          {desktopSplit ? 'Split View' : 'Preview Only'}
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCopyHtml}
          className="hidden sm:flex min-h-[34px] px-2.5 py-1.5 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] items-center gap-1 whitespace-nowrap"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy HTML</span>
        </button>
        <button
          type="button"
          onClick={onDownloadHtml}
          className="hidden sm:flex min-h-[34px] px-2.5 py-1.5 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#d5d9e2] items-center gap-1 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>

        {/* Narrow overflow menu (< 640px) */}
        <div ref={toolbarMoreRef} className="relative sm:hidden">
          <button
            type="button"
            title="More Markdown options"
            aria-label="More Markdown options"
            aria-haspopup="menu"
            aria-expanded={toolbarMoreOpen}
            onClick={() => setToolbarMoreOpen((v) => !v)}
            className="min-w-[36px] min-h-[34px] rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#d5d9e2] flex items-center justify-center"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          <AnchoredPopover
            open={toolbarMoreOpen}
            onClose={() => setToolbarMoreOpen(false)}
            containerRef={toolbarMoreRef}
            align="right"
            side="bottom"
            role="menu"
            ariaLabel="Markdown actions"
            className="w-[216px] max-w-[calc(100vw-24px)] p-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleConvert();
                setToolbarMoreOpen(false);
              }}
              className="w-full min-h-[42px] px-3 rounded-lg flex items-center justify-between text-[12px] font-medium hover:bg-[#262932]"
            >
              <span>Mode</span>
              <span className={convertEnabled ? 'text-[#f5b49b]' : 'text-[#98a0ae]'}>
                {convertEnabled ? 'Markdown' : 'Plain Text'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setToolbarMoreOpen(false);
                onCopyHtml();
              }}
              className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[12px] font-medium hover:bg-[#262932]"
            >
              <Copy className="w-4 h-4 text-[#98a0ae]" />
              Copy HTML
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setToolbarMoreOpen(false);
                onDownloadHtml();
              }}
              className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[12px] font-medium hover:bg-[#262932]"
            >
              <Download className="w-4 h-4 text-[#98a0ae]" />
              Export HTML
            </button>
          </AnchoredPopover>
        </div>

        <button
          type="button"
          onClick={onPushToLabel}
          className="min-h-[34px] px-2.5 py-1.5 rounded-md bg-[#e85d2a] hover:bg-[#f26c3b] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
        >
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span>Send to Label</span>
        </button>
      </div>
    </div>
  );
};
