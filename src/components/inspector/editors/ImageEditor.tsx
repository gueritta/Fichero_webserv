import React from 'react';
import { Crop, Eraser, FlipHorizontal2, Scissors, Upload, WrapText } from 'lucide-react';
import type {
  ImageCutout,
  ImageCutoutPreset,
  ImageElement,
  ImageFilterPreset,
  ImageToolTab,
  LabelScene,
  MarkdownElement,
  SceneElement,
} from '../../../types/studio';
import { DEFAULT_CURVE } from '../../../engine/curveMath';
import {
  createCutoutFromPreset,
  getCutoutPresetPoints,
  isPolygonEditableCutout,
} from '../../../engine/thermal/cutoutGeometry';
import { CurvesEditor } from '../../CurvesEditor';

export interface ImageEditorProps {
  el: ImageElement;
  scene: LabelScene;
  histogram?: number[];
  imageToolTab: ImageToolTab;
  cropMode: boolean;
  cutoutMode: boolean;
  eraserMode: boolean;
  eraserSizePx: number;
  eraserRestore: boolean;
  onImageToolTabChange: (tab: ImageToolTab) => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onToggleCrop: (v: boolean) => void;
  onToggleCutout: (v: boolean) => void;
  onToggleEraser: (v: boolean) => void;
  onChangeEraserSize: (v: number) => void;
  onChangeEraserRestore: (v: boolean) => void;
  onPromoteOverlayToText: (imgEl: ImageElement) => void;
  onReplaceImage: (id: string, file: File) => void;
}

const IMAGE_TABS: Array<{ id: ImageToolTab; label: string }> = [
  { id: 'transform', label: 'Src' },
  { id: 'crop', label: 'Crop' },
  { id: 'cutout', label: 'Cutout' },
  { id: 'adjust', label: 'Curves' },
  { id: 'filter', label: 'Filter' },
  { id: 'more', label: 'Mask' },
];

const CUTOUT_PRESETS: Array<{ id: ImageCutoutPreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'rect', label: 'Rect' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'trapezoid', label: 'Trapezoid' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hexagon', label: 'Hexagon' },
];

export const ImageEditor: React.FC<ImageEditorProps> = ({
  el: img,
  scene,
  histogram,
  imageToolTab,
  cropMode,
  cutoutMode,
  eraserMode,
  eraserSizePx,
  eraserRestore,
  onImageToolTabChange,
  onChangeElement,
  onToggleCrop,
  onToggleCutout,
  onToggleEraser,
  onChangeEraserSize,
  onChangeEraserRestore,
  onPromoteOverlayToText,
  onReplaceImage,
}) => {
  const updateImageConfig = (
    patch: Partial<ImageElement['image']>,
    commit = true,
    label?: string
  ) => {
    onChangeElement(img.id, { image: { ...img.image, ...patch } }, commit, label || 'Edit image');
  };

  const updateCutout = (patch: Partial<ImageCutout>, commit = true, label = 'Edit cutout') => {
    const base: ImageCutout =
      img.cutout && img.cutout.shape !== 'none'
        ? img.cutout
        : createCutoutFromPreset('trapezoid');
    onChangeElement(img.id, { cutout: { ...base, ...patch } }, commit, label);
  };

  const activeCutout = img.cutout && img.cutout.shape !== 'none' ? img.cutout : null;
  const editableCutout = isPolygonEditableCutout(activeCutout);
  const mdElements = scene.elements.filter((e): e is MarkdownElement => e.type === 'markdown');
  const mdWrappingCount = mdElements.filter(
    (m) => m.styles?.container?.dynamic?.mode && m.styles.container.dynamic.mode !== 'off'
  ).length;

  const applyTrapezoidPreset = (tl: number, tr: number, br: number, bl: number, label: string) => {
    onChangeElement(
      img.id,
      {
        cutout: {
          ...(activeCutout || createCutoutFromPreset('trapezoid')),
          shape: 'trapezoid',
          points: [
            { x: tl, y: 0 },
            { x: tr, y: 0 },
            { x: br, y: 1 },
            { x: bl, y: 1 },
          ],
        },
      },
      true,
      label
    );
  };

  const applyTriangleDir = (dir: 'up' | 'down' | 'left' | 'right') => {
    const pts =
      dir === 'down'
        ? [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0.5, y: 1 },
          ]
        : dir === 'left'
        ? [
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 0.5 },
          ]
        : dir === 'right'
        ? [
            { x: 0, y: 0 },
            { x: 1, y: 0.5 },
            { x: 0, y: 1 },
          ]
        : getCutoutPresetPoints('triangle');
    onChangeElement(
      img.id,
      {
        cutout: {
          ...(activeCutout || createCutoutFromPreset('triangle')),
          shape: 'triangle',
          points: pts,
        },
      },
      true,
      `Triangle cutout: ${dir}`
    );
  };

  const mirrorCutoutX = () => {
    if (!activeCutout) return;
    const pts =
      activeCutout.points && activeCutout.points.length >= 3
        ? activeCutout.points
        : getCutoutPresetPoints(activeCutout.shape, activeCutout.radius);
    onChangeElement(
      img.id,
      {
        cutout: {
          ...activeCutout,
          points: pts.map((p) => ({ x: 1 - p.x, y: p.y })),
        },
      },
      true,
      'Flip cutout horizontally'
    );
  };

  const enableWrapOnMarkdown = () => {
    for (const md of mdElements) {
      if (!md.styles?.container?.dynamic || md.styles.container.dynamic.mode === 'off') {
        onChangeElement(
          md.id,
          {
            styles: {
              ...md.styles,
              container: {
                ...md.styles.container,
                dynamic: {
                  mode: 'wrap',
                  timing: 'live',
                  clearancePx: md.styles.container.dynamic?.clearancePx ?? 8,
                },
              },
            },
          },
          true,
          'Enable dynamic wrap on Markdown'
        );
      }
    }
  };

  return (
    <div className="space-y-3">
      {img.asset && (
        <div className="px-2 py-1 rounded bg-[#111214] border border-[#262932] text-[10px] font-mono text-[#7f8796] flex items-center justify-between gap-2">
          <span className="truncate">{img.asset.originalName}</span>
          <span className="shrink-0">{img.asset.hash.slice(0, 8)}</span>
        </div>
      )}

      <div className="grid grid-cols-6 gap-0.5 p-1 rounded-lg bg-[#111214] border border-[#292c34]">
        {IMAGE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onImageToolTabChange(t.id)}
            className={`px-1 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
              imageToolTab === t.id
                ? 'bg-[#e85d2a] text-white'
                : 'text-[#98a0ae] hover:text-white hover:bg-[#1e2026]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {imageToolTab === 'transform' && (
        <div className="space-y-2.5">
          <label className="block space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Fit mode</span>
            <select
              value={img.image.fit || 'contain'}
              onChange={(e) =>
                updateImageConfig(
                  { fit: e.target.value as 'contain' | 'cover' | 'stretch' },
                  true,
                  'Change image fit'
                )
              }
              className="studio-input text-[11px]"
            >
              <option value="contain">Contain (preserve aspect)</option>
              <option value="cover">Cover (fill box)</option>
              <option value="stretch">Stretch</option>
            </select>
          </label>
          <label className="w-full py-1.5 px-3 rounded-md bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[11px] text-[#eceef2] flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Replace image file
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onReplaceImage(img.id, f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}

      {imageToolTab === 'crop' && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onToggleCrop(!cropMode)}
            className={`w-full py-1.5 px-3 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              cropMode
                ? 'bg-[#e85d2a] text-white'
                : 'bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#eceef2]'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            {cropMode ? 'Editing crop box on canvas…' : 'Open on-canvas crop box'}
          </button>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {(['x', 'y', 'w', 'h'] as const).map((k) => {
              const base = img.crop || { x: 0, y: 0, w: img.naturalW, h: img.naturalH };
              return (
                <label key={k} className="space-y-0.5">
                  <span className="text-[#98a0ae] uppercase text-[10px]">{k} (px)</span>
                  <input
                    type="number"
                    value={base[k]}
                    onChange={(e) =>
                      onChangeElement(
                        img.id,
                        {
                          crop: {
                            ...base,
                            [k]: Math.max(k === 'w' || k === 'h' ? 8 : 0, Number(e.target.value) || 0),
                          },
                        },
                        true,
                        'Adjust crop'
                      )
                    }
                    className="studio-input font-mono tabular-nums"
                  />
                </label>
              );
            })}
          </div>
          {img.crop && (
            <button
              type="button"
              onClick={() => onChangeElement(img.id, { crop: undefined }, true, 'Reset crop')}
              className="w-full py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] text-[11px] text-[#d5d9e2]"
            >
              Reset crop
            </button>
          )}
        </div>
      )}

      {imageToolTab === 'cutout' && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              if (!cutoutMode && (!img.cutout || img.cutout.shape === 'none')) {
                onChangeElement(
                  img.id,
                  { cutout: createCutoutFromPreset('trapezoid') },
                  true,
                  'Set trapezoid cutout'
                );
              }
              onToggleCutout(!cutoutMode);
            }}
            className={`w-full py-1.5 px-3 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              cutoutMode
                ? 'bg-[#e85d2a] text-white'
                : 'bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#eceef2]'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            {cutoutMode ? 'Editing cutout live on canvas…' : 'Open live cutout editor'}
          </button>

          <div className="space-y-1">
            <span className="text-[10px] text-[#98a0ae]">Simple form</span>
            <div className="grid grid-cols-4 gap-1">
              {CUTOUT_PRESETS.map((p) => {
                const active = (img.cutout?.shape || 'none') === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.id === 'none') {
                        onChangeElement(img.id, { cutout: undefined }, true, 'Clear cutout');
                        if (cutoutMode) onToggleCutout(false);
                      } else {
                        onChangeElement(
                          img.id,
                          { cutout: createCutoutFromPreset(p.id, img.cutout) },
                          true,
                          `Cutout: ${p.label}`
                        );
                      }
                    }}
                    className={`py-1 px-1 rounded text-[10px] font-medium border transition-colors truncate ${
                      active
                        ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                        : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeCutout && (
            <>
              <div className="flex p-0.5 rounded bg-[#111214] border border-[#292c34] text-[10.5px]">
                <button
                  type="button"
                  onClick={() => updateCutout({ mode: 'keep' }, true, 'Cutout mode: keep')}
                  className={`flex-1 py-1 rounded transition-colors ${
                    (activeCutout.mode || 'keep') === 'keep'
                      ? 'bg-[#262932] text-white font-medium'
                      : 'text-[#98a0ae]'
                  }`}
                >
                  Keep inside
                </button>
                <button
                  type="button"
                  onClick={() => updateCutout({ mode: 'punch' }, true, 'Cutout mode: punch')}
                  className={`flex-1 py-1 rounded transition-colors ${
                    activeCutout.mode === 'punch'
                      ? 'bg-[#262932] text-white font-medium'
                      : 'text-[#98a0ae]'
                  }`}
                >
                  Punch hole
                </button>
              </div>

              {activeCutout.shape === 'rounded' && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#98a0ae]">Corner radius</span>
                    <span className="font-mono tabular-nums text-[#eceef2]">
                      {Math.round((activeCutout.radius ?? 0.16) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={48}
                    value={Math.round((activeCutout.radius ?? 0.16) * 100)}
                    onChange={(e) =>
                      updateCutout({ radius: Number(e.target.value) / 100 }, false)
                    }
                    onPointerUp={(e) =>
                      updateCutout(
                        { radius: Number((e.target as HTMLInputElement).value) / 100 },
                        true,
                        'Cutout radius'
                      )
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}

              {activeCutout.shape === 'trapezoid' && (
                <div className="space-y-1.5">
                  <span className="text-[10px] text-[#98a0ae]">Trapezoid presets</span>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => applyTrapezoidPreset(0.16, 0.84, 1, 0, 'Trapezoid top narrow')}
                      className="py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2]"
                    >
                      Top ╲╱
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTrapezoidPreset(0, 1, 0.84, 0.16, 'Trapezoid bottom narrow')}
                      className="py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2]"
                    >
                      Bot ╱╲
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTrapezoidPreset(0, 0.72, 1, 0, 'Trapezoid slant right')}
                      className="py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2]"
                    >
                      Slant R
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTrapezoidPreset(0.28, 1, 1, 0, 'Trapezoid slant left')}
                      className="py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2]"
                    >
                      Slant L
                    </button>
                  </div>
                </div>
              )}

              {activeCutout.shape === 'triangle' && (
                <div className="space-y-1.5">
                  <span className="text-[10px] text-[#98a0ae]">Triangle direction</span>
                  <div className="grid grid-cols-4 gap-1">
                    {(['up', 'down', 'left', 'right'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => applyTriangleDir(dir)}
                        className="py-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] capitalize text-[#d5d9e2]"
                      >
                        {dir}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#98a0ae]">Cutout outline</span>
                  <span className="font-mono tabular-nums text-[#eceef2]">
                    {(activeCutout.outlineMm ?? 0).toFixed(1)} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={activeCutout.outlineMm ?? 0}
                  onChange={(e) =>
                    updateCutout({ outlineMm: Number(e.target.value) }, false)
                  }
                  onPointerUp={(e) =>
                    updateCutout(
                      { outlineMm: Number((e.target as HTMLInputElement).value) },
                      true,
                      'Cutout outline'
                    )
                  }
                  className="w-full studio-slider"
                />
              </div>

              {editableCutout && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={mirrorCutoutX}
                    className="flex-1 py-1 px-2 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2] flex items-center justify-center gap-1"
                  >
                    <FlipHorizontal2 className="w-3 h-3" /> Flip X
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeElement(
                        img.id,
                        { cutout: createCutoutFromPreset(activeCutout.shape, activeCutout) },
                        true,
                        'Reset cutout vertices'
                      )
                    }
                    className="flex-1 py-1 px-2 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10.5px] text-[#d5d9e2]"
                  >
                    Reset ({activeCutout.points?.length ?? 0} pts)
                  </button>
                </div>
              )}

              {/* MD dynamic text link helper */}
              <div className="p-2 rounded-md bg-[#111214] border border-[#262932] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] text-[#98a0ae]">
                  <WrapText className="w-3 h-3 text-[#e85d2a] shrink-0" />
                  <span>
                    {mdElements.length === 0
                      ? 'Add a Markdown block to wrap text around this cutout.'
                      : mdWrappingCount > 0
                      ? `Live polygon wrap active on ${mdWrappingCount} MD block${mdWrappingCount > 1 ? 's' : ''}.`
                      : 'MD block found with dynamic wrap off.'}
                  </span>
                </div>
                {mdElements.length > 0 && mdWrappingCount === 0 && (
                  <button
                    type="button"
                    onClick={enableWrapOnMarkdown}
                    className="w-full py-1 rounded bg-[#e85d2a]/15 hover:bg-[#e85d2a]/25 border border-[#e85d2a]/40 text-[10.5px] font-medium text-[#ffb090]"
                  >
                    Enable live wrap on MD
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {imageToolTab === 'adjust' && (
        <CurvesEditor
          curve={img.image.curve || DEFAULT_CURVE}
          histogram={histogram}
          onChange={(curve) => updateImageConfig({ curve }, false)}
          onCommit={(curve) => updateImageConfig({ curve }, true, 'Adjust tone curve')}
        />
      )}

      {imageToolTab === 'filter' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {(['none', 'bw', 'sharpen', 'posterize'] as ImageFilterPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateImageConfig({ filter: preset }, true, `Filter: ${preset}`)}
                className={`py-1.5 rounded text-[11px] font-medium capitalize border transition-colors ${
                  (img.image.filter || 'none') === preset
                    ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                    : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2] hover:bg-[#2a2d36]'
                }`}
              >
                {preset === 'bw' ? 'High B&W' : preset}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-[#7f8796]">
            Pre-dither tone filter applied before the image&apos;s Dithering section.
          </p>
        </div>
      )}

      {imageToolTab === 'more' && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onToggleEraser(!eraserMode)}
            className={`w-full py-1.5 px-3 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 ${
              eraserMode
                ? 'bg-[#e85d2a] text-white'
                : 'bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[#eceef2]'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" /> {eraserMode ? 'Brushing mask…' : 'Open eraser brush'}
          </button>
          <div className="flex p-0.5 rounded bg-[#111214] border border-[#292c34] text-[10.5px]">
            <button
              type="button"
              onClick={() => onChangeEraserRestore(false)}
              className={`flex-1 py-1 rounded ${
                !eraserRestore ? 'bg-[#262932] text-white' : 'text-[#98a0ae]'
              }`}
            >
              Erase
            </button>
            <button
              type="button"
              onClick={() => onChangeEraserRestore(true)}
              className={`flex-1 py-1 rounded ${
                eraserRestore ? 'bg-[#262932] text-white' : 'text-[#98a0ae]'
              }`}
            >
              Restore
            </button>
          </div>
          <input
            type="range"
            min={6}
            max={48}
            value={eraserSizePx}
            onChange={(e) => onChangeEraserSize(Number(e.target.value))}
            className="w-full studio-slider"
          />
          {img.mask && (
            <button
              type="button"
              onClick={() => onChangeElement(img.id, { mask: undefined }, true, 'Clear mask')}
              className="w-full py-1 rounded bg-[#1e2026] text-[11px] text-[#d5d9e2]"
            >
              Clear mask
            </button>
          )}
          <label className="flex items-center justify-between text-[11px] text-[#eceef2] pt-2 border-t border-[#292c34] cursor-pointer">
            <span>Flattened text caption</span>
            <input
              type="checkbox"
              checked={Boolean(img.image.textOverlay?.enabled)}
              onChange={(e) =>
                updateImageConfig(
                  {
                    textOverlay: {
                      enabled: e.target.checked,
                      text: img.image.textOverlay?.text || 'CAPTION',
                      sizeMm: img.image.textOverlay?.sizeMm || 3.5,
                      yPct: img.image.textOverlay?.yPct ?? 82,
                      color: img.image.textOverlay?.color || 'white',
                      bgBox: img.image.textOverlay?.bgBox ?? true,
                    },
                  },
                  true
                )
              }
              className="accent-[#e85d2a]"
            />
          </label>
          {img.image.textOverlay?.enabled && (
            <div className="space-y-2">
              <input
                type="text"
                value={img.image.textOverlay.text}
                onChange={(e) =>
                  updateImageConfig(
                    { textOverlay: { ...img.image.textOverlay!, text: e.target.value } },
                    true
                  )
                }
                className="studio-input"
              />
              <button
                type="button"
                onClick={() => onPromoteOverlayToText(img)}
                className="text-[11px] text-[#e85d2a]"
              >
                Promote to live text
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
