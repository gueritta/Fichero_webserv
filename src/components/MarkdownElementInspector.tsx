import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { FontRef, MarkdownElement, ServerAssetRecord } from '../types/studio';
import { detectMarkdownSyntax } from '../markdown/parser';
import {
  BUILTIN_PRESETS,
  cloneStyleConfig,
  MD_FONT_OPTIONS,
  resetAllDecorations,
  resetRuleDecoration,
  syncLegacyFromDecoration,
} from '../markdown/themes';
import { DynamicLayoutControls } from '../markdown/ThermalBorderControls';
import type { ElementDecoration, ElementStyleRule, StyleTargetKey } from '../markdown/types';
import { MAX_MD_BYTES, ROLE_DISPLAY, SUB_ELEMENT_ROLES } from './markdown-inspector/markdownInspectorConfig';
import { MarkdownSourceSection } from './markdown-inspector/MarkdownSourceSection';
import { MarkdownContainerAccordion } from './markdown-inspector/MarkdownContainerAccordion';
import { MarkdownRoleAccordion } from './markdown-inspector/MarkdownRoleAccordion';

interface MarkdownElementInspectorProps {
  el: MarkdownElement;
  serverFonts: ServerAssetRecord[];
  onChange: (patch: Partial<MarkdownElement>, commit?: boolean, label?: string) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onToast: (msg: string) => void;
}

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
      <MarkdownSourceSection
        source={el.source}
        originalName={el.originalName}
        fileError={fileError}
        detected={detected}
        onImportFile={importFile}
        onChangeSource={(value, commit, label) => onChange({ source: value }, commit, label)}
        onSetDetected={setDetected}
      />

      {/* Theme Presets (non-destructive) */}
      <div className="pt-2.5 border-t border-[#292c34] space-y-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0 flex-nowrap">
          <span className="text-[11px] font-medium text-[#eceef2] min-w-0 truncate">Theme Preset</span>
          <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                onChange({ styles: resetAllDecorations(el.styles) }, true, 'Reset all decorations');
                onToast('Reset all element decorations');
              }}
              className="text-[10px] text-[#98a0ae] hover:text-[#e85d2a] flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Reset Box & Rule Decorations on all sub-elements"
            >
              <RotateCcw className="w-2.5 h-2.5 shrink-0" /> Reset all
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(
                  { styles: cloneStyleConfig(BUILTIN_PRESETS[0].config), roleFonts: undefined },
                  true,
                  'Reset Markdown style'
                );
                onToast('Reset Markdown theme');
              }}
              className="text-[10px] text-[#7f8796] hover:text-white whitespace-nowrap shrink-0"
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
              onClick={() =>
                onChange(
                  { styles: cloneStyleConfig(preset.config), roleFonts: undefined },
                  true,
                  `Theme: ${preset.name}`
                )
              }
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

        <MarkdownContainerAccordion
          open={openRole === 'container'}
          container={c}
          onToggle={() => setOpenRole(openRole === 'container' ? null : 'container')}
          onUpdateContainer={updateContainer}
        />

        {SUB_ELEMENT_ROLES.map((roleKey) => (
          <MarkdownRoleAccordion
            key={roleKey}
            roleKey={roleKey}
            open={openRole === roleKey}
            rule={el.styles.elements[roleKey]}
            selectedFontFamily={el.roleFonts?.[roleKey]?.family}
            fontChoices={fontChoices}
            onToggle={() => setOpenRole(openRole === roleKey ? null : roleKey)}
            onUploadFont={onUploadFont}
            onUpdateFont={(family) => updateRoleFont(roleKey, family)}
            onUpdateRule={(patch, commit) => updateRoleRule(roleKey, patch, commit)}
            onUpdateDecoration={(deco, commit) => updateRoleDecoration(roleKey, deco, commit)}
            onResetDecoration={() => resetRoleDeco(roleKey)}
          />
        ))}
      </div>

      {/* Dynamic Reflow */}
      <div className="pt-2.5 border-t border-[#292c34]">
        <DynamicLayoutControls
          value={c.dynamic}
          onChange={(dynamic, commit) => updateContainer({ dynamic }, commit)}
        />
      </div>
    </div>
  );
};
