import React from 'react';
import type {
  CounterElement,
  FontRef,
  SceneElement,
  ServerAssetRecord,
  TextAlign,
  TextElement,
  VerticalAlign,
} from '../../../types/studio';
import { MM_TO_PT } from '../../../types/studio';
import { resolveCounterText } from '../../../engine/thermalEngine';
import { BUILTIN_FONTS } from '../../../constants/studioConfig';
import { ThermalTextWarning } from '../InspectorPrimitives';

export interface TextCounterEditorProps {
  el: TextElement | CounterElement;
  serialNumber: string | null;
  serverFonts: ServerAssetRecord[];
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
}

const FONT_WEIGHTS = [400, 500, 600, 700, 800] as const;
const COUNTER_TOKENS = ['{n}', '{serial}', '{date}', '{time}'] as const;

export const TextCounterEditor: React.FC<TextCounterEditorProps> = ({
  el,
  serialNumber,
  serverFonts,
  onChangeElement,
  onUploadFont,
}) => {
  const uploadedFontNames = serverFonts
    .map((f) =>
      f.originalName
        .replace(/\.(ttf|otf|woff2)$/i, '')
        .replace(/[^a-zA-Z0-9\- ]+/g, ' ')
        .trim()
    )
    .filter((n) => n && !BUILTIN_FONTS.includes(n));
  const allFontOptions = [...BUILTIN_FONTS, ...uploadedFontNames];

  const applyFontSelection = (target: TextElement | CounterElement, family: string) => {
    const serverFont = serverFonts.find(
      (f) =>
        f.originalName
          .replace(/\.(ttf|otf|woff2)$/i, '')
          .replace(/[^a-zA-Z0-9\- ]+/g, ' ')
          .trim() === family
    );
    onChangeElement(
      target.id,
      {
        font: family,
        fontRef: {
          family,
          assetId: serverFont?.id,
          path: serverFont?.path,
          weight: target.weight ?? (target.bold ? 700 : 400),
          fallback: 'Plus Jakarta Sans',
        },
      },
      true,
      'Change font'
    );
  };

  if (el.type === 'text') {
    const t = el;
    const weight = t.weight ?? (t.bold ? 700 : 400);
    return (
      <div className="space-y-2.5">
        <label className="block space-y-1">
          <span className="text-[10px] text-[#98a0ae]">Text</span>
          <textarea
            rows={2}
            value={t.text}
            onChange={(e) => onChangeElement(t.id, { text: e.target.value }, false)}
            onBlur={() => onChangeElement(t.id, { text: t.text }, true, 'Edit text')}
            className="studio-input resize-y"
          />
        </label>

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
                      const ref = await onUploadFont(f);
                      if (ref)
                        onChangeElement(
                          t.id,
                          { font: ref.family, fontRef: ref },
                          true,
                          'Upload font'
                        );
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          <select
            value={t.fontRef?.family || t.font}
            onChange={(e) => applyFontSelection(t, e.target.value)}
            className="studio-input text-[11px]"
          >
            {allFontOptions.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Size (mm)</span>
            <input
              type="number"
              step={0.2}
              min={1}
              max={28}
              value={t.size}
              onChange={(e) =>
                onChangeElement(t.id, { size: Math.max(1, Number(e.target.value) || 3) }, false)
              }
              onBlur={() => onChangeElement(t.id, { size: t.size }, true, 'Resize text')}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Size (pt)</span>
            <input
              type="number"
              step={0.5}
              min={3}
              max={80}
              value={Math.round(t.size * MM_TO_PT * 10) / 10}
              onChange={(e) => {
                const mm = Math.round(((Number(e.target.value) || 10) / MM_TO_PT) * 10) / 10;
                onChangeElement(t.id, { size: Math.max(1, Math.min(28, mm)) }, false);
              }}
              onBlur={() => onChangeElement(t.id, { size: t.size }, true, 'Resize text pt')}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Weight</span>
            <select
              value={weight}
              onChange={(e) =>
                onChangeElement(
                  t.id,
                  { weight: Number(e.target.value), bold: Number(e.target.value) >= 600 },
                  true,
                  'Font weight'
                )
              }
              className="studio-input font-mono text-[11px]"
            >
              {FONT_WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Tracking (mm)</span>
            <input
              type="number"
              step={0.05}
              min={-0.5}
              max={3}
              value={t.tracking ?? 0}
              onChange={(e) =>
                onChangeElement(t.id, { tracking: Number(e.target.value) || 0 }, false)
              }
              onBlur={() => onChangeElement(t.id, { tracking: t.tracking }, true, 'Tracking')}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Line height</span>
            <input
              type="number"
              step={0.05}
              min={0.9}
              max={2.6}
              value={t.lineHeight ?? 1.2}
              onChange={(e) =>
                onChangeElement(
                  t.id,
                  { lineHeight: Math.max(0.9, Number(e.target.value) || 1.2) },
                  false
                )
              }
              onBlur={() => onChangeElement(t.id, { lineHeight: t.lineHeight }, true, 'Line height')}
              className="studio-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[#98a0ae]">Align H</span>
            <select
              value={t.align}
              onChange={(e) =>
                onChangeElement(t.id, { align: e.target.value as TextAlign }, true, 'Align text')
              }
              className="studio-input text-[11px]"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label className="space-y-0.5 col-span-2">
            <span className="text-[10px] text-[#98a0ae]">Vertical Align</span>
            <select
              value={t.vAlign || 'top'}
              onChange={(e) =>
                onChangeElement(
                  t.id,
                  { vAlign: e.target.value as VerticalAlign },
                  true,
                  'Vertical align'
                )
              }
              className="studio-input text-[11px]"
            >
              <option value="top">Top</option>
              <option value="middle">Middle</option>
              <option value="bottom">Bottom</option>
            </select>
          </label>
        </div>

        <ThermalTextWarning sizeMm={t.size} weight={weight} />

        <div className="flex flex-wrap gap-3 text-[11px]">
          <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
            <input
              type="checkbox"
              checked={t.wrap !== false}
              onChange={(e) => onChangeElement(t.id, { wrap: e.target.checked }, true, 'Wrap')}
              className="accent-[#e85d2a]"
            />
            Wrap
          </label>
          <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(t.shrinkToFit)}
              onChange={(e) =>
                onChangeElement(t.id, { shrinkToFit: e.target.checked }, true, 'Shrink to fit')
              }
              className="accent-[#e85d2a]"
            />
            Shrink-fit
          </label>
          <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(t.italic)}
              onChange={(e) =>
                onChangeElement(t.id, { italic: e.target.checked }, true, 'Toggle italic')
              }
              className="accent-[#e85d2a]"
            />
            Italic
          </label>
        </div>
      </div>
    );
  }

  const c = el;
  const weight = c.weight ?? (c.bold ? 700 : 400);
  return (
    <div className="space-y-2.5">
      <label className="block space-y-1">
        <span className="text-[10px] text-[#98a0ae]">Template</span>
        <input
          type="text"
          value={c.template}
          onChange={(e) => onChangeElement(c.id, { template: e.target.value }, false)}
          onBlur={() => onChangeElement(c.id, { template: c.template }, true, 'Edit counter template')}
          className="studio-input font-mono text-[11px]"
        />
      </label>
      <div className="flex flex-wrap gap-1">
        {COUNTER_TOKENS.map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() =>
              onChangeElement(
                c.id,
                { template: `${c.template}${c.template ? ' ' : ''}${tok}` },
                true,
                'Insert token'
              )
            }
            className="px-2 py-0.5 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] font-mono text-[#d5d9e2]"
          >
            +{tok}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Start</span>
          <input
            type="number"
            value={c.start}
            onChange={(e) =>
              onChangeElement(c.id, { start: Number(e.target.value) || 0 }, true, 'Edit start')
            }
            className="studio-input font-mono tabular-nums px-1.5"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Step</span>
          <input
            type="number"
            min={1}
            value={c.step}
            onChange={(e) =>
              onChangeElement(
                c.id,
                { step: Math.max(1, Number(e.target.value) || 1) },
                true,
                'Edit step'
              )
            }
            className="studio-input font-mono tabular-nums px-1.5"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Pad</span>
          <input
            type="number"
            min={1}
            max={10}
            value={c.padWidth}
            onChange={(e) =>
              onChangeElement(
                c.id,
                { padWidth: Math.max(1, Math.min(10, Number(e.target.value) || 1)) },
                true,
                'Edit padding'
              )
            }
            className="studio-input font-mono tabular-nums px-1.5"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Prefix</span>
          <input
            type="text"
            value={c.prefix}
            onChange={(e) => onChangeElement(c.id, { prefix: e.target.value }, true, 'Edit prefix')}
            className="studio-input font-mono text-[11px]"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Suffix</span>
          <input
            type="text"
            value={c.suffix}
            onChange={(e) => onChangeElement(c.id, { suffix: e.target.value }, true, 'Edit suffix')}
            className="studio-input font-mono text-[11px]"
          />
        </label>
      </div>
      <div className="p-2 rounded bg-[#111214] border border-[#292c34] space-y-0.5 text-[10px] font-mono tabular-nums">
        <div className="text-[#7f8796]">Per-copy preview</div>
        <div className="text-[#eceef2]">#1 → {resolveCounterText(c, 0, serialNumber)}</div>
        <div className="text-[#98a0ae]">#2 → {resolveCounterText(c, 1, serialNumber)}</div>
      </div>
      <select
        value={c.fontRef?.family || c.font}
        onChange={(e) => applyFontSelection(c, e.target.value)}
        className="studio-input text-[11px]"
      >
        {allFontOptions.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Size (mm)</span>
          <input
            type="number"
            step={0.2}
            min={1}
            max={22}
            value={c.size}
            onChange={(e) =>
              onChangeElement(
                c.id,
                { size: Math.max(1, Number(e.target.value) || 2.6) },
                true,
                'Resize counter'
              )
            }
            className="studio-input font-mono tabular-nums"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Weight</span>
          <select
            value={weight}
            onChange={(e) =>
              onChangeElement(
                c.id,
                { weight: Number(e.target.value), bold: Number(e.target.value) >= 600 },
                true
              )
            }
            className="studio-input font-mono text-[11px]"
          >
            {FONT_WEIGHTS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Tracking (mm)</span>
          <input
            type="number"
            step={0.05}
            min={-0.5}
            max={3}
            value={c.tracking ?? 0}
            onChange={(e) =>
              onChangeElement(c.id, { tracking: Number(e.target.value) || 0 }, true)
            }
            className="studio-input font-mono tabular-nums"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[10px] text-[#98a0ae]">Align H</span>
          <select
            value={c.align}
            onChange={(e) =>
              onChangeElement(c.id, { align: e.target.value as TextAlign }, true, 'Align counter')
            }
            className="studio-input text-[11px]"
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
      <ThermalTextWarning sizeMm={c.size} weight={weight} />
      <div className="flex flex-wrap gap-3 text-[11px]">
        <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={c.wrap !== false}
            onChange={(e) => onChangeElement(c.id, { wrap: e.target.checked }, true)}
            className="accent-[#e85d2a]"
          />
          Wrap
        </label>
        <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(c.shrinkToFit)}
            onChange={(e) => onChangeElement(c.id, { shrinkToFit: e.target.checked }, true)}
            className="accent-[#e85d2a]"
          />
          Shrink-fit
        </label>
        <label className="flex items-center gap-1.5 text-[#d5d9e2] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(c.italic)}
            onChange={(e) => onChangeElement(c.id, { italic: e.target.checked }, true)}
            className="accent-[#e85d2a]"
          />
          Italic
        </label>
      </div>
    </div>
  );
};
