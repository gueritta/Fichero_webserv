import React, { useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, RotateCcw, Sparkles, Upload } from 'lucide-react';
import type { FontRef, MarkdownElement, ServerAssetRecord } from '../types/studio';
import { detectMarkdownSyntax } from '../markdown/parser';
import {
  BUILTIN_PRESETS,
  cloneStyleConfig,
  MD_FONT_OPTIONS,
  resetAllDecorations,
  resetRuleDecoration,
  resolveElementDecoration,
  syncLegacyFromDecoration,
  TARGET_LABELS,
} from '../markdown/themes';
import { DecorationControls } from '../markdown/DecorationControls';
import {
  DynamicLayoutControls,
  ThermalBorderControls,
} from '../markdown/ThermalBorderControls';
import type { ElementDecoration, ElementStyleRule, StyleTargetKey, TextAlignKind } from '../markdown/types';

interface MarkdownElementInspectorProps {
  el: MarkdownElement;
  serverFonts: ServerAssetRecord[];
  onChange: (patch: Partial<MarkdownElement>, commit?: boolean, label?: string) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onToast: (msg: string) => void;
}

const SUB_ELEMENT_ROLES: Array<Exclude<StyleTargetKey, 'container'>> = [
  'h1',
  'h2',
  'h3',
  'body',
  'table',
  'list',
  'blockquote',
  'code',
  'hr',
  'h4',
  'h5',
  'h6',
];

const ROLE_DISPLAY: Record<StyleTargetKey, string> = {
  container: 'Page / Container',
  h1: 'H1 · Title',
  h2: 'H2 · Heading',
  h3: 'H3 · Subheading',
  h4: 'H4',
  h5: 'H5',
  h6: 'H6',
  body: 'Paragraph',
  table: 'Table',
  list: 'List',
  blockquote: 'Blockquote',
  code: 'Code Block',
  hr: 'Horizontal Rule (HR)',
  link: 'Link',
};

const MAX_MD_BYTES = 2 * 1024 * 1024;

export const MarkdownElementInspector: React.FC<MarkdownElementInspectorProps> = ({
  el,
  serverFonts,
  onChange,
  onUploadFont,
  onToast,
}) => {
  const [openRole, setOpenRole] = useState<StyleTargetKey | null>('h1');
  const [detected, setDetected] = useState<string[] | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const importFile = async (file: File) => {
    setFileError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.md') && !lower.endsWith('.txt')) {
      setFileError('Only .md or .txt files are supported.');
      return;
    }
    if (file.size === 0) {
      setFileError('Selected file is empty.');
      return;
    }
    if (file.size > MAX_MD_BYTES) {
      setFileError('File exceeds 2 MB limit.');
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        setFileError('File contains only whitespace.');
        return;
      }
      const det = detectMarkdownSyntax(text);
      setDetected(det.hasMarkdown ? det.features : null);
      onChange({ source: text, originalName: file.name }, true, 'Import Markdown file');
      onToast(`Loaded ${file.name}`);
    } catch {
      setFileError('Could not read file.');
    }
  };

  const updateContainer = (patch: Partial<MarkdownElement['styles']['container']>, commit = false) => {
    onChange(
      {
        styles: {
          ...el.styles,
          themeId: 'modified',
          container: { ...el.styles.container, ...patch },
        },
      },
      commit,
      'Style Markdown container'
    );
  };

  const updateRoleRule = (
    role: Exclude<StyleTargetKey, 'container'>,
    patch: Partial<ElementStyleRule>,
    commit = false
  ) => {
    onChange(
      {
        styles: {
          ...el.styles,
          themeId: 'modified',
          elements: {
            ...el.styles.elements,
            [role]: { ...el.styles.elements[role], ...patch },
          },
        },
      },
      commit,
      `Style Markdown ${role.toUpperCase()}`
    );
  };

  const updateRoleDecoration = (
    role: Exclude<StyleTargetKey, 'container'>,
    deco: ElementDecoration,
    commit = false
  ) => {
    const synced = syncLegacyFromDecoration(el.styles.elements[role], deco);
    onChange(
      {
        styles: {
          ...el.styles,
          themeId: 'modified',
          elements: {
            ...el.styles.elements,
            [role]: synced,
          },
        },
      },
      commit,
      `Decorate Markdown ${role.toUpperCase()}`
    );
  };

  const resetRoleDeco = (role: Exclude<StyleTargetKey, 'container'>) => {
    const cleaned = resetRuleDecoration(el.styles.elements[role]);
    onChange(
      {
        styles: {
          ...el.styles,
          themeId: 'modified',
          elements: {
            ...el.styles.elements,
            [role]: cleaned,
          },
        },
      },
      true,
      `Reset ${role.toUpperCase()} decorations`
    );
    onToast(`Reset ${ROLE_DISPLAY[role]} decorations`);
  };

  const updateRoleFont = (role: Exclude<StyleTargetKey, 'container'>, family: string) => {
    const matchedServer = serverFonts.find(
      (f) => f.originalName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[^a-zA-Z0-9\- ]+/g, ' ').trim() === family
    );
    const nextRoleFonts = {
      ...(el.roleFonts || {}),
      [role]: {
        family,
        assetId: matchedServer?.id,
        path: matchedServer?.path,
        fallback: 'Plus Jakarta Sans',
      },
    };
    onChange(
      {
        roleFonts: nextRoleFonts,
        styles: {
          ...el.styles,
          themeId: 'modified',
          elements: {
            ...el.styles.elements,
            [role]: { ...el.styles.elements[role], fontFamily: family },
          },
        },
      },
      true,
      `Set ${role.toUpperCase()} font`
    );
  };

  const fontChoices = [
    ...MD_FONT_OPTIONS,
    ...serverFonts
      .map((f) => f.originalName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[^a-zA-Z0-9\- ]+/g, ' ').trim())
      .filter((name) => name && !MD_FONT_OPTIONS.includes(name)),
  ];

  const c = el.styles.container;

  const activeDecoCount = (role: Exclude<StyleTargetKey, 'container'>) => {
    const d = resolveElementDecoration(el.styles.elements[role], role);
    return [
      d.invert,
      d.background.enabled,
      d.border.enabled,
      d.barLeft.enabled,
      d.barRight.enabled,
      d.barBefore.enabled,
      d.barAfter.enabled,
    ].filter(Boolean).length;
  };

  return (
    <div
      className={`space-y-3 ${isDragging ? 'ring-1 ring-[#e85d2a] rounded-md p-1 -m-1 bg-[#e85d2a]/5' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) importFile(f);
      }}
    >
      {/* Source Input */}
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
              if (f) importFile(f);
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

        {el.originalName && (
          <div className="text-[10px] font-mono text-[#7f8796] truncate">
            Source: {el.originalName}
          </div>
        )}

        <textarea
          rows={5}
          value={el.source}
          onChange={(e) => onChange({ source: e.target.value }, false)}
          onBlur={() => onChange({ source: el.source }, true, 'Edit Markdown')}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            const det = detectMarkdownSyntax(pasted);
            setDetected(det.hasMarkdown ? det.features : null);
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
            <button type="button" onClick={() => setDetected(null)} className="text-[#7f8796] hover:text-white">
              OK
            </button>
          </div>
        )}
      </div>

      {/* Theme Presets (non-destructive) */}
      <div className="pt-2.5 border-t border-[#292c34] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#eceef2]">Theme Preset</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onChange({ styles: resetAllDecorations(el.styles) }, true, 'Reset all decorations');
                onToast('Reset all element decorations');
              }}
              className="text-[10px] text-[#98a0ae] hover:text-[#e85d2a] flex items-center gap-1"
              title="Reset Box & Rule Decorations on all sub-elements"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset all
            </button>
            <button
              type="button"
              onClick={() => {
                onChange({ styles: cloneStyleConfig(BUILTIN_PRESETS[0].config) }, true, 'Reset Markdown style');
                onToast('Reset Markdown theme');
              }}
              className="text-[10px] text-[#7f8796] hover:text-white"
              title="Reset entire theme to Minimal"
            >
              Theme
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {BUILTIN_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange({ styles: cloneStyleConfig(preset.config) }, true, `Theme: ${preset.name}`)}
              className={`py-1 px-2 rounded text-[11px] border transition-colors ${
                el.styles.themeId === preset.id
                  ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                  : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Markdown Element Options: Unified Accordion for Container + Every Sub-Element */}
      <div className="pt-2.5 border-t border-[#292c34] space-y-1.5">
        <span className="text-[11px] font-medium text-[#eceef2] block">Markdown Element Options</span>

        {/* Outer Container Accordion */}
        <div className="rounded border border-[#2a2e37] bg-[#191b20] overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenRole(openRole === 'container' ? null : 'container')}
            className="w-full px-2.5 py-2 flex items-center justify-between text-left hover:bg-[#21242b] transition-colors"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#eceef2]">
              {openRole === 'container' ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#e85d2a]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#6c7484]" />
              )}
              {ROLE_DISPLAY.container}
            </span>
          </button>

          {openRole === 'container' && (
            <div className="px-2.5 pb-2.5 pt-1 border-t border-[#252830] space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Pad X</span>
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={c.paddingX}
                    onChange={(e) => updateContainer({ paddingX: Number(e.target.value) || 0 }, false)}
                    onBlur={() => updateContainer({ paddingX: c.paddingX }, true)}
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Pad Y</span>
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={c.paddingY}
                    onChange={(e) => updateContainer({ paddingY: Number(e.target.value) || 0 }, false)}
                    onBlur={() => updateContainer({ paddingY: c.paddingY }, true)}
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Margin X</span>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={c.marginX ?? 0}
                    onChange={(e) => updateContainer({ marginX: Math.max(0, Number(e.target.value) || 0) }, false)}
                    onBlur={() => updateContainer({ marginX: c.marginX ?? 0 }, true)}
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Margin Y</span>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={c.marginY ?? 0}
                    onChange={(e) => updateContainer({ marginY: Math.max(0, Number(e.target.value) || 0) }, false)}
                    onBlur={() => updateContainer({ marginY: c.marginY ?? 0 }, true)}
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Para gap</span>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={c.paragraphGap}
                    onChange={(e) => updateContainer({ paragraphGap: Number(e.target.value) || 0 }, false)}
                    onBlur={() => updateContainer({ paragraphGap: c.paragraphGap }, true)}
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#98a0ae]">Align</span>
                  <select
                    value={c.textAlign || 'left'}
                    onChange={(e) => updateContainer({ textAlign: e.target.value as TextAlignKind }, true)}
                    className="studio-input text-[11px]"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                    <option value="justify">Justify</option>
                  </select>
                </label>
              </div>

              <div className="pt-2 border-t border-[#262932]">
                <ThermalBorderControls
                  style={c.borderStyle}
                  width={c.borderWidth}
                  color={c.borderColor}
                  sides={c.borderSides}
                  radius={c.borderRadius}
                  onChange={(patch, commit) => updateContainer(patch, commit)}
                />
              </div>

              <label className="flex items-center justify-between text-[11px] text-[#d5d9e2] cursor-pointer">
                <span>Inverted dark block</span>
                <input
                  type="checkbox"
                  checked={c.backgroundColor === '#000000' || c.backgroundColor === '#111214'}
                  onChange={(e) => updateContainer({ backgroundColor: e.target.checked ? '#000000' : '#ffffff' }, true)}
                  className="accent-[#e85d2a]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Sub-Element Accordions — Every element shares identical <DecorationControls /> */}
        {SUB_ELEMENT_ROLES.map((roleKey) => {
          const isOpen = openRole === roleKey;
          const rule = el.styles.elements[roleKey];
          const deco = resolveElementDecoration(rule, roleKey);
          const count = activeDecoCount(roleKey);
          const shortLabel = TARGET_LABELS.find((t) => t.key === roleKey)?.label ?? roleKey.toUpperCase();

          return (
            <div key={roleKey} className="rounded border border-[#2a2e37] bg-[#191b20] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenRole(isOpen ? null : roleKey)}
                className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#21242b] transition-colors"
              >
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#eceef2] min-w-0 truncate">
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#6c7484] shrink-0" />
                  )}
                  <span className="truncate">{ROLE_DISPLAY[roleKey]}</span>
                </span>
                {count > 0 && (
                  <span className="text-[9.5px] font-mono text-[#e85d2a] shrink-0">
                    {count} active
                  </span>
                )}
              </button>

              {isOpen && (
                <div className="px-2.5 pb-2.5 pt-2 border-t border-[#252830] space-y-3 bg-[#15171c]">
                  {/* Typography (skip for HR) */}
                  {roleKey !== 'hr' && (
                    <div className="space-y-2">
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
                                    const fontRef = await onUploadFont(f);
                                    if (fontRef) updateRoleFont(roleKey, fontRef.family);
                                  }
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>
                        <select
                          value={el.roleFonts?.[roleKey]?.family || rule.fontFamily}
                          onChange={(e) => updateRoleFont(roleKey, e.target.value)}
                          className="studio-input text-[11px]"
                        >
                          {fontChoices.map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#98a0ae]">Size (pt/px)</span>
                          <input
                            type="number"
                            min={6}
                            max={48}
                            step={1}
                            value={rule.fontSize}
                            onChange={(e) => updateRoleRule(roleKey, { fontSize: Number(e.target.value) || 12 }, false)}
                            onBlur={() => updateRoleRule(roleKey, { fontSize: rule.fontSize }, true)}
                            className="studio-input font-mono tabular-nums"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#98a0ae]">Weight</span>
                          <select
                            value={rule.fontWeight}
                            onChange={(e) => updateRoleRule(roleKey, { fontWeight: Number(e.target.value) }, true)}
                            className="studio-input text-[11px] font-mono"
                          >
                            {[400, 500, 600, 700, 800].map((w) => (
                              <option key={w} value={w}>{w}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#98a0ae]">Line height</span>
                          <input
                            type="number"
                            min={0.9}
                            max={2.6}
                            step={0.05}
                            value={rule.lineHeight}
                            onChange={(e) => updateRoleRule(roleKey, { lineHeight: Number(e.target.value) || 1.2 }, false)}
                            onBlur={() => updateRoleRule(roleKey, { lineHeight: rule.lineHeight }, true)}
                            className="studio-input font-mono tabular-nums"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#98a0ae]">Align</span>
                          <select
                            value={rule.textAlign}
                            onChange={(e) => updateRoleRule(roleKey, { textAlign: e.target.value as TextAlignKind }, true)}
                            className="studio-input text-[11px]"
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                            <option value="justify">Justify</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Unified Reusable Box & Rule Decoration Block */}
                  <div className={roleKey !== 'hr' ? 'pt-2.5 border-t border-[#262932]' : ''}>
                    <DecorationControls
                      value={deco}
                      elementLabel={shortLabel}
                      onChange={(nextDeco, commit) => updateRoleDecoration(roleKey, nextDeco, commit)}
                      onReset={() => resetRoleDeco(roleKey)}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Dynamic Reflow (persisted in styles.container.dynamic for presets/snippets/undo) */}
      <div className="pt-2.5 border-t border-[#292c34]">
        <DynamicLayoutControls
          value={c.dynamic}
          onChange={(dynamic, commit) => updateContainer({ dynamic }, commit)}
        />
      </div>
    </div>
  );
};
