import React, { useRef } from 'react';
import { AlertCircle, Sparkles, Upload } from 'lucide-react';
import { detectMarkdownSyntax } from '../../markdown/parser';

export interface MarkdownSourceSectionProps {
  source: string;
  originalName?: string;
  fileError: string | null;
  detected: string[] | null;
  onImportFile: (file: File) => void;
  onChangeSource: (value: string, commit: boolean, label?: string) => void;
  onSetDetected: (features: string[] | null) => void;
}

export const MarkdownSourceSection: React.FC<MarkdownSourceSectionProps> = ({
  source,
  originalName,
  fileError,
  detected,
  onImportFile,
  onChangeSource,
  onSetDetected,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#eceef2]">Markdown Source</span>
        <input
          ref={fileRef}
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
          onClick={() => fileRef.current?.click()}
          className="px-2 py-0.5 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2] flex items-center gap-1"
        >
          <Upload className="w-3 h-3 text-[#e85d2a]" />
          Import .md/.txt
        </button>
      </div>

      {originalName && (
        <div className="text-[10px] font-mono text-[#7f8796] truncate">
          Source: {originalName}
        </div>
      )}

      <textarea
        rows={5}
        value={source}
        onChange={(e) => onChangeSource(e.target.value, false)}
        onBlur={() => onChangeSource(source, true, 'Edit Markdown')}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text');
          const det = detectMarkdownSyntax(pasted);
          onSetDetected(det.hasMarkdown ? det.features : null);
        }}
        placeholder="Paste Markdown or drop a .md / .txt file…"
        spellCheck={false}
        className="studio-input font-mono text-[11px] leading-relaxed resize-y"
      />

      {fileError && (
        <div className="text-[10px] text-red-400 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" /> {fileError}
        </div>
      )}

      {detected && (
        <div className="text-[10px] text-[#d5d9e2] bg-[#1e2026] border border-[#323642] rounded px-2 py-1 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 truncate">
            <Sparkles className="w-3 h-3 text-[#e85d2a] shrink-0" />
            Detected: {detected.join(', ')}
          </span>
          <button
            type="button"
            onClick={() => onSetDetected(null)}
            className="text-[#7f8796] hover:text-white"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
};
