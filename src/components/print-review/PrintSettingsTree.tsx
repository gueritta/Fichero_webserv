import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export interface FoldableSectionProps {
  title: string;
  icon?: React.ReactNode;
  badge?: string;
  tone?: 'default' | 'warn' | 'danger';
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export const FoldableSection: React.FC<FoldableSectionProps> = ({
  title,
  icon,
  badge,
  tone = 'default',
  open,
  onToggle,
  children,
}) => {
  const badgeClass =
    tone === 'danger'
      ? 'bg-red-500/20 text-red-300 border-red-500/40'
      : tone === 'warn'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
      : 'bg-[#111214] text-[#8e96a6] border-[#262932]';

  return (
    <section
      className={`rounded-lg border overflow-hidden ${
        tone === 'danger'
          ? 'border-red-500/50 bg-[#1a1316]'
          : 'border-[#272a33] bg-[#16181d]'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#1c1f26] transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#8e96a6] shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#6c7484] shrink-0" />
          )}
          {icon && <span className="shrink-0 text-[#e85d2a]">{icon}</span>}
          <span className="text-[11.5px] font-semibold text-[#eceef2] truncate">
            {title}
          </span>
        </span>
        {badge && (
          <span
            className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono tabular-nums shrink-0 ${badgeClass}`}
          >
            {badge}
          </span>
        )}
      </button>
      {open && (
        <div className="px-3 pb-3 pt-2 border-t border-[#23262e] space-y-2.5">
          {children}
        </div>
      )}
    </section>
  );
};

export interface TreeSubsectionProps {
  title: string;
  badge?: string;
  tone?: 'default' | 'warn' | 'danger';
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export const TreeSubsection: React.FC<TreeSubsectionProps> = ({
  title,
  badge,
  tone = 'default',
  open,
  onToggle,
  children,
}) => {
  const badgeColor =
    tone === 'danger'
      ? 'text-red-300'
      : tone === 'warn'
      ? 'text-amber-300'
      : 'text-[#7f8796]';

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full py-1 px-1 -mx-1 rounded flex items-center justify-between gap-2 text-left hover:bg-[#1e2129] transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown className="w-3 h-3 text-[#7f8796] shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-[#656d7c] shrink-0" />
          )}
          <span className="text-[10.5px] font-medium text-[#cfd4de] truncate">
            {title}
          </span>
        </span>
        {badge && (
          <span className={`text-[9.5px] font-mono tabular-nums shrink-0 ${badgeColor}`}>
            {badge}
          </span>
        )}
      </button>
      {open && (
        <div className="ml-1.5 pl-2.5 border-l border-[#2c303a] space-y-2.5 py-0.5">
          {children}
        </div>
      )}
    </div>
  );
};
