import React from 'react';
import { RotateCcw, Shuffle } from 'lucide-react';
import type {
  DitherMode,
  DitherOptions,
  HalftoneDotShape,
  ImageElement,
  LabelScene,
  SceneElement,
} from '../../types/studio';
import {
  DITHER_MODELS,
  densityToThreshold,
  isDiffusionModel,
} from '../../engine/thermal/dithering';
import { SectionAccordion } from './InspectorPrimitives';

export interface DitheringSectionProps {
  el: ImageElement;
  scene: LabelScene;
  open: boolean;
  onToggle: () => void;
  onChangeElement: (
    id: string,
    patch: Partial<SceneElement>,
    commit?: boolean,
    historyLabel?: string
  ) => void;
}

export const DitheringSection: React.FC<DitheringSectionProps> = ({
  el: img,
  scene,
  open,
  onToggle,
  onChangeElement,
}) => {
  const updateImageConfig = (
    patch: Partial<ImageElement['image']>,
    commit = true,
    label?: string
  ) => {
    onChangeElement(
      img.id,
      { image: { ...img.image, ...patch } },
      commit,
      label || 'Edit image dithering'
    );
  };

  const updateDitherOpts = (
    patch: Partial<DitherOptions>,
    commit = true,
    label?: string
  ) => {
    updateImageConfig(
      { ditherOptions: { ...(img.image.ditherOptions || {}), ...patch } },
      commit,
      label || 'Adjust dither options'
    );
  };

  const rawDither = img.image.dither;
  const isInherited = !rawDither || rawDither === 'inherit';
  const effectiveDither: DitherMode =
    !rawDither || rawDither === 'inherit' ? scene.dither : rawDither;
  const effectiveMeta = DITHER_MODELS.find((m) => m.id === effectiveDither);
  const dOpts = img.image.ditherOptions || {};
  const bias = img.image.thresholdBias || 0;
  const hasCustom =
    !isInherited ||
    bias !== 0 ||
    Object.values(dOpts).some((v) => v !== undefined);

  const badgeText = isInherited
    ? `AUTO · ${effectiveDither.toUpperCase()}`
    : effectiveDither.toUpperCase();

  const handleReset = () => {
    updateImageConfig(
      {
        dither: 'inherit',
        thresholdBias: 0,
        ditherOptions: undefined,
      },
      true,
      'Reset dithering settings'
    );
  };

  const commitSlider = (
    val: number,
    fn: (v: number, commit: boolean) => void
  ) => fn(val, true);

  return (
    <SectionAccordion
      title="Dithering"
      badge={badgeText}
      open={open}
      onToggle={onToggle}
    >
      <div className="space-y-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#98a0ae]">Dither model</span>
            {hasCustom && (
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1 text-[10px] text-[#98a0ae] hover:text-white transition-colors"
                title="Reset dithering model and variables to label default"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset
              </button>
            )}
          </div>
          <select
            value={img.image.dither || 'inherit'}
            onChange={(e) =>
              updateImageConfig(
                { dither: e.target.value as 'inherit' | DitherMode },
                true,
                'Per-image dither model'
              )
            }
            className="studio-input text-[11px]"
          >
            <option value="inherit">Use label default ({scene.dither})</option>
            {DITHER_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} — {m.shortDesc}
              </option>
            ))}
          </select>
        </div>

        {/* Common threshold / burn bias variable */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-[#98a0ae]">Threshold bias</span>
            <span className="font-mono tabular-nums text-[#eceef2]">
              {bias > 0 ? `+${bias}` : bias}
            </span>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            value={bias}
            onChange={(e) =>
              updateImageConfig({ thresholdBias: Number(e.target.value) }, false)
            }
            onPointerUp={(e) =>
              commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                updateImageConfig({ thresholdBias: v }, c, 'Threshold bias')
              )
            }
            onTouchEnd={(e) =>
              commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                updateImageConfig({ thresholdBias: v }, c, 'Threshold bias')
              )
            }
            onKeyUp={(e) =>
              commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                updateImageConfig({ thresholdBias: v }, c, 'Threshold bias')
              )
            }
            className="w-full studio-slider"
          />
        </div>

        {/* Threshold model readout */}
        {effectiveDither === 'threshold' && (
          <div className="p-2 rounded-md bg-[#111214] border border-[#262932] flex items-center justify-between text-[10px] font-mono">
            <span className="text-[#98a0ae]">Effective cutoff</span>
            <span className="text-[#eceef2] tabular-nums">
              {densityToThreshold(scene.density, bias)} / 255
            </span>
          </div>
        )}

        {/* Error diffusion models: floyd, atkinson, sierra-lite, jjn */}
        {isDiffusionModel(effectiveDither) && (
          <div className="p-2 rounded-md bg-[#111214] border border-[#262932] space-y-2">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium text-[#c7cdd9]">
                {effectiveMeta?.label || effectiveDither} options
              </span>
              <span className="text-[#6d7585] font-mono">diffusion</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Error strength</span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {dOpts.strength ?? 100}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                value={dOpts.strength ?? 100}
                onChange={(e) =>
                  updateDitherOpts({ strength: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ strength: v }, c, 'Diffusion strength')
                  )
                }
                onTouchEnd={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ strength: v }, c, 'Diffusion strength')
                  )
                }
                onKeyUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ strength: v }, c, 'Diffusion strength')
                  )
                }
                className="w-full studio-slider"
              />
            </div>
            <label className="flex items-center justify-between text-[10.5px] text-[#d5d9e2] cursor-pointer">
              <span>Serpentine scan (reduce worms)</span>
              <input
                type="checkbox"
                checked={Boolean(dOpts.serpentine)}
                onChange={(e) =>
                  updateDitherOpts(
                    { serpentine: e.target.checked },
                    true,
                    'Toggle serpentine scan'
                  )
                }
                className="accent-[#e85d2a]"
              />
            </label>
          </div>
        )}

        {/* Ordered Bayer options */}
        {effectiveDither === 'bayer' && (
          <div className="p-2 rounded-md bg-[#111214] border border-[#262932] space-y-2">
            <div className="text-[10px] font-medium text-[#c7cdd9]">
              Ordered Bayer options
            </div>
            <div className="grid grid-cols-3 gap-1">
              {([2, 4, 8] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    updateDitherOpts({ bayerSize: sz }, true, `Bayer ${sz}×${sz}`)
                  }
                  className={`py-1 rounded text-[10.5px] font-mono border ${
                    (dOpts.bayerSize ?? 4) === sz
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2]'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Pattern spread</span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {dOpts.spread ?? 100}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                value={dOpts.spread ?? 100}
                onChange={(e) =>
                  updateDitherOpts({ spread: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Bayer spread')
                  )
                }
                onTouchEnd={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Bayer spread')
                  )
                }
                onKeyUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Bayer spread')
                  )
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}

        {/* Halftone Screen options */}
        {effectiveDither === 'halftone' && (
          <div className="p-2 rounded-md bg-[#111214] border border-[#262932] space-y-2">
            <div className="text-[10px] font-medium text-[#c7cdd9]">
              Halftone screen options
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['circle', 'diamond', 'line'] as HalftoneDotShape[]).map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() =>
                    updateDitherOpts({ dotShape: sh }, true, `Halftone: ${sh}`)
                  }
                  className={`py-1 rounded text-[10.5px] capitalize border ${
                    (dOpts.dotShape || 'circle') === sh
                      ? 'bg-[#e85d2a] border-[#e85d2a] text-white'
                      : 'bg-[#1e2026] border-[#2f333d] text-[#d5d9e2]'
                  }`}
                >
                  {sh}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Dot pitch</span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {dOpts.dotSize ?? 5} dots
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={14}
                value={dOpts.dotSize ?? 5}
                onChange={(e) =>
                  updateDitherOpts({ dotSize: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ dotSize: v }, c, 'Halftone dot size')
                  )
                }
                onTouchEnd={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ dotSize: v }, c, 'Halftone dot size')
                  )
                }
                onKeyUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ dotSize: v }, c, 'Halftone dot size')
                  )
                }
                className="w-full studio-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Screen angle</span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {dOpts.angleDeg ?? 45}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                value={dOpts.angleDeg ?? 45}
                onChange={(e) =>
                  updateDitherOpts({ angleDeg: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ angleDeg: v }, c, 'Halftone angle')
                  )
                }
                onTouchEnd={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ angleDeg: v }, c, 'Halftone angle')
                  )
                }
                onKeyUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ angleDeg: v }, c, 'Halftone angle')
                  )
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}

        {/* Grain Noise options */}
        {effectiveDither === 'noise' && (
          <div className="p-2 rounded-md bg-[#111214] border border-[#262932] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium text-[#c7cdd9]">
                Grain noise options
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[9.5px] font-mono text-[#6d7585] tabular-nums">
                  #{dOpts.seed ?? 1337}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDitherOpts(
                      { seed: Math.floor(Math.random() * 99999) },
                      true,
                      'Shuffle grain seed'
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[10px] text-[#d5d9e2] flex items-center gap-1"
                >
                  <Shuffle className="w-2.5 h-2.5" /> Seed
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#98a0ae]">Grain spread</span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {dOpts.spread ?? 100}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                value={dOpts.spread ?? 100}
                onChange={(e) =>
                  updateDitherOpts({ spread: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Grain spread')
                  )
                }
                onTouchEnd={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Grain spread')
                  )
                }
                onKeyUp={(e) =>
                  commitSlider(Number((e.target as HTMLInputElement).value), (v, c) =>
                    updateDitherOpts({ spread: v }, c, 'Grain spread')
                  )
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </div>
    </SectionAccordion>
  );
};
