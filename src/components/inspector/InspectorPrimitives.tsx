import React from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { DOTS_PER_MM } from '../../types/studio';
import {
  DEFAULT_STEP_MM,
  MIN_LIGHT_TEXT_MM,
  MIN_LIGHT_WEIGHT,
  MIN_TEXT_LEGIBILITY_MM,
} from '../../constants/studioConfig';

export interface SectionAccordionProps {
  title: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export const SectionAccordion: React.FC<SectionAccordionProps> = ({
  title,
  badge,
  open,
  onToggle,
  children,
}) => (
  <section className="rounded-lg border border-[#272a33] bg-[#16181d] overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full min-h-[42px] px-3 py-2.5 flex items-center justify-between gap-2 text-left bg-[#1a1c22] hover:bg-[#21242c] transition-colors"
    >
      <span className="flex items-center gap-2 text-[12px] font-semibold text-[#eceef2] min-w-0">
        {open ? (
          <ChevronDown className="w-4 h-4 text-[#e85d2a] shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-[#6c7484] shrink-0" />
        )}
        <span className="truncate">{title}</span>
      </span>
      {badge && (
        <span className="text-[10px] font-mono text-[#8e96a6] shrink-0">{badge}</span>
      )}
    </button>
    {open && <div className="p-3 space-y-3 border-t border-[#242730]">{children}</div>}
  </section>
);

export interface MmStepperInputProps {
  label: string;
  value: number | undefined;
  step?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  showDots?: boolean;
  onChange: (val: number | undefined, commit: boolean) => void;
}

export const MmStepperInput: React.FC<MmStepperInputProps> = ({
  label,
  value,
  step = DEFAULT_STEP_MM,
  min,
  max,
  placeholder,
  showDots = true,
  onChange,
}) => {
  const dots = value !== undefined && Number.isFinite(value) ? Math.round(value * DOTS_PER_MM) : null;
  const nudge = (dir: -1 | 1) => {
    const base = value ?? 0;
    let next = Math.round((base + dir * step) * 100) / 100;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onChange(next, true);
  };

  return (
    <label className="space-y-1 block min-w-0">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className="text-[#98a0ae] truncate">{label}</span>
        {showDots && dots !== null && (
          <span className="font-mono text-[9px] text-[#6d7585] tabular-nums shrink-0">{dots}d</span>
        )}
      </div>
      <div className="flex items-stretch gap-0.5">
        <button
          type="button"
          onClick={() => nudge(-1)}
          aria-label={`Decrease ${label}`}
          className="min-w-[36px] min-h-[38px] px-2 rounded-l-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[14px] font-mono text-[#c5cbd6] shrink-0"
        >
          -
        </button>
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === '' && placeholder) {
              onChange(undefined, false);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isFinite(parsed)) return;
            const clamped =
              min !== undefined && max !== undefined
                ? Math.max(min, Math.min(max, parsed))
                : min !== undefined
                  ? Math.max(min, parsed)
                  : parsed;
            onChange(clamped, false);
          }}
          onBlur={() => onChange(value, true)}
          className="studio-input rounded-none min-w-0 flex-1 font-mono tabular-nums px-1.5 text-center text-[12px]"
        />
        <button
          type="button"
          onClick={() => nudge(1)}
          aria-label={`Increase ${label}`}
          className="min-w-[36px] min-h-[38px] px-2 rounded-r-lg bg-[#1e2026] hover:bg-[#2a2d36] border border-[#2f333d] text-[14px] font-mono text-[#c5cbd6] shrink-0"
        >
          +
        </button>
      </div>
    </label>
  );
};

export interface ThermalTextWarningProps {
  sizeMm: number;
  weight: number;
}

export const ThermalTextWarning: React.FC<ThermalTextWarningProps> = ({ sizeMm, weight }) => {
  if (sizeMm < MIN_TEXT_LEGIBILITY_MM || (sizeMm < MIN_LIGHT_TEXT_MM && weight < MIN_LIGHT_WEIGHT)) {
    return (
      <div className="p-2 rounded bg-[#2a2216] border border-amber-500/40 text-[10px] text-amber-300 flex items-start gap-1.5">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Small x-height ({sizeMm.toFixed(1)} mm ≈ {Math.round(sizeMm * DOTS_PER_MM)} dots) or light stroke may blur on the {DOTS_PER_MM.toFixed(2)} dots/mm head.
        </span>
      </div>
    );
  }
  return null;
};
