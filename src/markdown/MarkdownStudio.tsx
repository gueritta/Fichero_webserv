import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import type {
  BlockStyleOverride,
  ContainerStyleRule,
  ElementStyleRule,
  MarkdownPreset,
  MarkdownStyleConfig,
  StyleTargetKey,
} from './types';
import {
  blocksToSafeHtml,
  detectMarkdownSyntax,
  parseMarkdown,
  SAMPLE_MARKDOWN,
} from './parser';
import {
  BUILTIN_PRESETS,
  cloneStyleConfig,
  loadCustomPresets,
  MD_STORAGE_KEYS,
  saveCustomPresets,
} from './themes';
import { MarkdownRenderer } from './MarkdownRenderer';
import { MarkdownStylePanel } from './MarkdownStylePanel';
import { downloadBlob, uid } from '../utils/storage';
import {
  ALLOWED_MD_EXTS,
  MAX_MD_FILE_BYTES,
  buildStyledMarkdownHtml,
  extractLabelLinesFromBlocks,
} from './studio/markdownExport';
import { MarkdownStudioToolbar } from './studio/MarkdownStudioToolbar';
import { MarkdownStudioBanners, type ViewPaneMode } from './studio/MarkdownStudioBanners';

interface MarkdownStudioProps {
  onSendToLabel: (lines: string[]) => void;
  onToast: (msg: string) => void;
}

export const MarkdownStudio: React.FC<MarkdownStudioProps> = ({
  onSendToLabel,
  onToast,
}) => {
  // Content and Style rules are stored SEPARATELY so theme/slider edits never mutate source Markdown
  const [sourceText, setSourceText] = useState<string>(() => {
    try {
      return localStorage.getItem(MD_STORAGE_KEYS.source) ?? SAMPLE_MARKDOWN;
    } catch {
      return SAMPLE_MARKDOWN;
    }
  });

  const [customPresets, setCustomPresets] = useState<MarkdownPreset[]>(() => loadCustomPresets());

  const [styleConfig, setStyleConfig] = useState<MarkdownStyleConfig>(() => {
    try {
      const raw = localStorage.getItem(MD_STORAGE_KEYS.style);
      if (raw) return JSON.parse(raw);
    } catch {
      // fall through
    }
    return cloneStyleConfig(BUILTIN_PRESETS[0].config);
  });

  const [blockOverrides, setBlockOverrides] = useState<Record<string, BlockStyleOverride>>(() => {
    try {
      const raw = localStorage.getItem(MD_STORAGE_KEYS.overrides);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [selectedTarget, setSelectedTarget] = useState<StyleTargetKey>('h1');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [desktopSplit, setDesktopSplit] = useState(true);
  const [mobilePane, setMobilePane] = useState<ViewPaneMode>('preview');
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [autoConvertBanner, setAutoConvertBanner] = useState<{ features: string[]; dismissed: boolean } | null>(null);
  const [convertEnabled, setConvertEnabled] = useState(true);

  // Separate persistence effects
  useEffect(() => {
    try {
      localStorage.setItem(MD_STORAGE_KEYS.source, sourceText);
    } catch {
      // ignore quota
    }
  }, [sourceText]);

  useEffect(() => {
    try {
      localStorage.setItem(MD_STORAGE_KEYS.style, JSON.stringify(styleConfig));
    } catch {
      // ignore quota
    }
  }, [styleConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(MD_STORAGE_KEYS.overrides, JSON.stringify(blockOverrides));
    } catch {
      // ignore quota
    }
  }, [blockOverrides]);

  // Parse Markdown AST safely (or plain text paragraphs if user toggled conversion off)
  const blocks = useMemo(() => {
    if (!sourceText.trim()) return [];
    if (!convertEnabled) {
      return sourceText
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, idx) => ({
          id: `plain_${idx}`,
          type: 'paragraph' as const,
          children: [{ type: 'text' as const, value: p.trim() }],
          raw: p,
        }));
    }
    return parseMarkdown(sourceText);
  }, [sourceText, convertEnabled]);

  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets]
  );

  const handleFile = useCallback(
    async (file: File) => {
      setFileError(null);
      const lowerName = file.name.toLowerCase();
      if (!ALLOWED_MD_EXTS.some((ext) => lowerName.endsWith(ext))) {
        setFileError(`Unsupported file type "${file.name}". Upload a .md or .txt file.`);
        return;
      }
      if (file.size === 0) {
        setFileError(`"${file.name}" is empty.`);
        return;
      }
      if (file.size > MAX_MD_FILE_BYTES) {
        setFileError(`"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Maximum supported size is 2.0 MB.`);
        return;
      }
      try {
        const text = await file.text();
        if (!text.trim()) {
          setFileError(`"${file.name}" contains only whitespace.`);
          return;
        }
        setSourceText(text);
        setBlockOverrides({});
        setSelectedBlockId(null);
        const det = detectMarkdownSyntax(text);
        if (det.hasMarkdown) {
          setConvertEnabled(true);
          setAutoConvertBanner({ features: det.features, dismissed: false });
        } else {
          setAutoConvertBanner(null);
        }
        onToast(`Imported ${file.name}`);
      } catch {
        setFileError(`Could not read "${file.name}".`);
      }
    },
    [onToast]
  );

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    const det = detectMarkdownSyntax(pasted);
    if (det.hasMarkdown) {
      setAutoConvertBanner({ features: det.features, dismissed: false });
    }
  };

  const handleUpdateContainer = (patch: Partial<ContainerStyleRule>) => {
    setStyleConfig((prev) => ({
      ...prev,
      themeId: prev.themeId.startsWith('custom_') ? prev.themeId : 'modified',
      container: { ...prev.container, ...patch },
    }));
  };

  const handleUpdateElement = (
    key: Exclude<StyleTargetKey, 'container'>,
    patch: Partial<ElementStyleRule>
  ) => {
    if (selectedBlockId) {
      setBlockOverrides((prev) => ({
        ...prev,
        [selectedBlockId]: { ...(prev[selectedBlockId] || {}), ...patch },
      }));
      return;
    }
    setStyleConfig((prev) => ({
      ...prev,
      themeId: prev.themeId.startsWith('custom_') ? prev.themeId : 'modified',
      elements: {
        ...prev.elements,
        [key]: { ...prev.elements[key], ...patch },
      },
    }));
  };

  const handleSaveCustomPreset = (name: string) => {
    const id = uid('custom');
    const nextPreset: MarkdownPreset = {
      id,
      name,
      description: 'Saved custom theme',
      isCustom: true,
      config: cloneStyleConfig({ ...styleConfig, themeId: id }),
    };
    const next = [...customPresets, nextPreset];
    setCustomPresets(next);
    saveCustomPresets(next);
    setStyleConfig((prev) => ({ ...prev, themeId: id }));
    onToast(`Saved theme "${name}"`);
  };

  const handleDeleteCustomPreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomPresets(next);
    if (styleConfig.themeId === id) {
      setStyleConfig(cloneStyleConfig(BUILTIN_PRESETS[0].config));
    }
    onToast('Deleted custom theme');
  };

  const handleResetAll = () => {
    setStyleConfig(cloneStyleConfig(BUILTIN_PRESETS[0].config));
    setBlockOverrides({});
    setSelectedBlockId(null);
    onToast('Styles reset to Minimal default');
  };

  const handleCopySafeHtml = async () => {
    const html = blocksToSafeHtml(blocks);
    try {
      await navigator.clipboard.writeText(html);
      onToast('Copied sanitized HTML to clipboard');
    } catch {
      onToast('Clipboard access blocked by browser');
    }
  };

  const handleDownloadHtml = () => {
    const doc = buildStyledMarkdownHtml(blocks, styleConfig);
    downloadBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), 'markdown_styled.html');
    onToast('Downloaded styled HTML');
  };

  const handlePushToLabel = () => {
    const lines = extractLabelLinesFromBlocks(blocks, 4);
    if (lines.length === 0) {
      onToast('Add Markdown content before sending to a label');
      return;
    }
    onSendToLabel(lines);
  };

  const handleSelectBlock = (blockId: string, elementKey: Exclude<StyleTargetKey, 'container'>) => {
    if (!blockId) {
      setSelectedBlockId(null);
      return;
    }
    setSelectedBlockId(blockId);
    setSelectedTarget(elementKey);
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-[#111214] overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
    >
      <MarkdownStudioToolbar
        convertEnabled={convertEnabled}
        desktopSplit={desktopSplit}
        onImportFile={handleFile}
        onToggleConvert={() => setConvertEnabled((v) => !v)}
        onToggleDesktopSplit={() => setDesktopSplit((s) => !s)}
        onCopyHtml={handleCopySafeHtml}
        onDownloadHtml={handleDownloadHtml}
        onPushToLabel={handlePushToLabel}
      />

      <MarkdownStudioBanners
        fileError={fileError}
        autoConvertBanner={autoConvertBanner}
        convertEnabled={convertEnabled}
        mobilePane={mobilePane}
        onDismissFileError={() => setFileError(null)}
        onEnableConvertFromBanner={() => {
          setConvertEnabled(true);
          setAutoConvertBanner(null);
          onToast('Converted to structured elements');
        }}
        onDismissBanner={() =>
          setAutoConvertBanner((prev) => (prev ? { ...prev, dismissed: true } : null))
        }
        onChangeMobilePane={setMobilePane}
      />

      {/* Main Split-Pane Body */}
      <div className="relative flex-1 min-h-0 flex">
        {/* SOURCE EDITOR PANE */}
        <section
          className={`${
            mobilePane === 'source' ? 'flex' : 'hidden'
          } ${desktopSplit ? 'lg:flex' : 'lg:hidden'} w-full lg:w-[34%] lg:min-w-[290px] lg:max-w-[480px] flex-col border-r border-[#292c34] bg-[#141519]`}
        >
          <div className="px-3.5 py-2 border-b border-[#23262e] flex items-center justify-between text-[11px] text-[#98a0ae]">
            <span>Source Markdown / Plain Text</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums">{blocks.length} blocks</span>
              {sourceText && (
                <button
                  type="button"
                  title="Clear text"
                  onClick={() => {
                    setSourceText('');
                    setBlockOverrides({});
                    setSelectedBlockId(null);
                  }}
                  className="p-1 rounded hover:text-[#e85d2a]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <textarea
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            onPaste={handlePaste}
            placeholder="Paste raw Markdown or plain text here, or drag & drop a .md / .txt file…"
            spellCheck={false}
            className="flex-1 w-full p-4 bg-[#111214] text-[#eceef2] font-mono text-[16px] lg:text-[13px] leading-relaxed resize-none outline-none placeholder:text-[#5c6372]"
          />
        </section>

        {/* LIVE STYLED PREVIEW PANE */}
        <section
          className={`${
            mobilePane === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-1 min-w-0 flex-col bg-[#0e0f12]`}
        >
          <div className="px-4 py-2 border-b border-[#23262e] bg-[#141519] flex items-center justify-between text-[11px] text-[#98a0ae]">
            <span>Live Preview · click any element to override its style</span>
            {selectedBlockId && (
              <button
                type="button"
                onClick={() => setSelectedBlockId(null)}
                className="text-[#e85d2a] hover:text-[#f26c3b]"
              >
                Clear selection
              </button>
            )}
          </div>
          <div
            className="flex-1 overflow-auto p-4 sm:p-8"
            onClick={() => setSelectedBlockId(null)}
          >
            <MarkdownRenderer
              blocks={blocks}
              styleConfig={styleConfig}
              blockOverrides={blockOverrides}
              selectedBlockId={selectedBlockId}
              onSelectBlock={(id, key) => {
                handleSelectBlock(id, key);
                if (typeof window !== 'undefined' && window.innerWidth < 1024 && id) {
                  setMobilePane('style');
                }
              }}
            />
          </div>
        </section>

        {/* DYNAMIC STYLING CONTROLS PANE */}
        <aside
          className={`${
            mobilePane === 'style' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[292px] shrink-0 flex-col border-l border-[#292c34] min-h-0`}
        >
          <MarkdownStylePanel
            styleConfig={styleConfig}
            presets={allPresets}
            selectedTarget={selectedTarget}
            selectedBlockId={selectedBlockId}
            selectedBlockOverride={selectedBlockId ? blockOverrides[selectedBlockId] || null : null}
            onSelectTarget={setSelectedTarget}
            onClearSelectedBlock={() => setSelectedBlockId(null)}
            onUpdateContainer={handleUpdateContainer}
            onUpdateElement={handleUpdateElement}
            onResetBlockOverride={(id) => {
              setBlockOverrides((prev) => {
                const next = { ...prev };
                delete next[id];
                return next;
              });
              onToast('Reset block style to global');
            }}
            onApplyPreset={(preset) => {
              setStyleConfig(cloneStyleConfig(preset.config));
              setBlockOverrides({});
              setSelectedBlockId(null);
              onToast(`Applied "${preset.name}" theme`);
            }}
            onSaveCustomPreset={handleSaveCustomPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onResetAll={handleResetAll}
          />
        </aside>

        {/* Drag-and-drop visual target */}
        {isDragging && (
          <div className="absolute inset-0 z-40 bg-[#111214]/85 border-2 border-dashed border-[#e85d2a] flex flex-col items-center justify-center pointer-events-none">
            <Upload className="w-8 h-8 text-[#e85d2a] mb-2" />
            <div className="text-[15px] font-semibold text-white">Drop .md or .txt file to import</div>
            <div className="text-[12px] text-[#98a0ae] mt-1">Maximum file size 2 MB</div>
          </div>
        )}
      </div>
    </div>
  );
};
