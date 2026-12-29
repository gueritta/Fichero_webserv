import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FontRef } from '../../types/studio';
import type {
  ElementDecoration,
  ElementStyleRule,
  StyleTargetKey,
  TextAlignKind,
} from '../../markdown/types';
import { resolveElementDecoration, TARGET_LABELS } from '../../markdown/themes';
import { DecorationControls } from '../../markdown/DecorationControls';
import { ROLE_DISPLAY, countActiveDecorations } from './markdownInspectorConfig';

export interface MarkdownRoleAccordionProps {
  roleKey: Exclude<StyleTargetKey, 'container'>;
  open: boolean;
  rule: ElementStyleRule;
  selectedFontFamily?: string;
  fontChoices: string[];
  onToggle: () => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onUpdateFont: (family: string) => void;
  onUpdateRule: (patch: Partial<ElementStyleRule>, commit?: boolean) => void;
  onUpdateDecoration: (deco: ElementDecoration, commit?: boolean) => void;
  onResetDecoration: () => void;
}

export const MarkdownRoleAccordion: React.FC<MarkdownRoleAccordionProps> = ({
  roleKey,
  open,
  rule,
  selectedFontFamily,
  fontChoices,
  onToggle,
  onUploadFont,
  onUpdateFont,
  onUpdateRule,
  onUpdateDecoration,
  onResetDecoration,
}) => {
  const deco = resolveElementDecoration(rule, roleKey);
  const count = countActiveDecorations(deco);
  const shortLabel = TARGET_LABELS.find((t) => t.key === roleKey)?.label ?? roleKey.toUpperCase();

  return (
    <div className="rounded-lg border border-[#2a2e37] bg-[#191b20] overflow-hidden min-w-0">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#21242b] transition-colors min-w-0"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#eceef2] min-w-0 truncate">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#6c7484] shrink-0" />
          )}
          <span className="truncate">{ROLE_DISPLAY[roleKey]}</span>
        </span>
        {count > 0 && (
          <span className="text-[9.5px] font-mono text-[#e85d2a] shrink-0 whitespace-nowrap">
            {count} active
          </span>
        )}
      </button>

      {open && (
        <div className="px-2 pb-2.5 pt-2 border-t border-[#252830] space-y-2.5 bg-[#15171c] min-w-0">
          {/* Typography (skip for HR) */}
          {roleKey !== 'hr' && (
            <div className="ml-1.5 pl-2.5 border-l border-[#2e323d] space-y-2 min-w-0">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-[10px] text-[#98a0ae]">Font</span>
                  {onUploadFont && (
                    <label className="text-[10px] text-[#e85d2a] hover:text-[#f26c3b] cursor-pointer whitespace-nowrap shrink-0">
                      + Upload font
                      <input
                        type="file"
                        accept=".ttf,.otf,.woff2"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const fontRef = await onUploadFont(f);
                            if (fontRef) onUpdateFont(fontRef.family);
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <select
                  value={selectedFontFamily || rule.fontFamily}
                  onChange={(e) => onUpdateFont(e.target.value)}
                  className="studio-input w-full min-w-0 text-[11px]"
                >
                  {fontChoices.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5 min-w-0">
                <label className="space-y-0.5 min-w-0">
                  <span className="text-[10px] text-[#98a0ae]">Size (pt/px)</span>
                  <input
                    type="number"
                    min={6}
                    max={48}
                    step={1}
                    value={rule.fontSize}
                    onChange={(e) => onUpdateRule({ fontSize: Number(e.target.value) || 12 }, false)}
                    onBlur={() => onUpdateRule({ fontSize: rule.fontSize }, true)}
                    className="studio-input w-full min-w-0 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-0.5 min-w-0">
                  <span className="text-[10px] text-[#98a0ae]">Weight</span>
                  <select
                    value={rule.fontWeight}
                    onChange={(e) => onUpdateRule({ fontWeight: Number(e.target.value) }, true)}
                    className="studio-input w-full min-w-0 text-[11px] font-mono"
                  >
                    {[400, 500, 600, 700, 800].map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5 min-w-0">
                  <span className="text-[10px] text-[#98a0ae]">Line height</span>
                  <input
                    type="number"
                    min={0.9}
                    max={2.6}
                    step={0.05}
                    value={rule.lineHeight}
                    onChange={(e) => onUpdateRule({ lineHeight: Number(e.target.value) || 1.2 }, false)}
                    onBlur={() => onUpdateRule({ lineHeight: rule.lineHeight }, true)}
                    className="studio-input w-full min-w-0 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-0.5 min-w-0">
                  <span className="text-[10px] text-[#98a0ae]">Align</span>
                  <select
                    value={rule.textAlign}
                    onChange={(e) => onUpdateRule({ textAlign: e.target.value as TextAlignKind }, true)}
                    className="studio-input w-full min-w-0 text-[11px]"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                    <option value="justify">Justify</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-[#1a1d24] border border-[#2a2e38] text-[11px] text-[#e6e9f0] cursor-pointer min-w-0 hover:bg-[#222630] transition-colors">
                <span className="truncate">Invert (white on black)</span>
                <input
                  type="checkbox"
                  checked={deco.invert}
                  onChange={(e) => onUpdateDecoration({ ...deco, invert: e.target.checked }, true)}
                  aria-label={`Invert ${shortLabel}`}
                  className="accent-[#e85d2a] cursor-pointer shrink-0"
                />
              </label>
            </div>
          )}

          {/* Unified Reusable Nested Tree Decorations */}
          <div className={roleKey !== 'hr' ? 'pt-2 border-t border-[#242730] min-w-0' : 'min-w-0'}>
            <DecorationControls
              value={deco}
              elementLabel={shortLabel}
              hideInvert={roleKey !== 'hr'}
              onChange={onUpdateDecoration}
              onReset={onResetDecoration}
            />
          </div>
        </div>
      )}
    </div>
  );
};
