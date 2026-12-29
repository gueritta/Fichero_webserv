import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export interface ToggleFeatureRowProps {
  label: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children?: React.ReactNode;
  defaultExpanded?: boolean;
}

/**
 * Nested tree-branch feature row used inside Box & Rule Decorations.
 * Uses a clean horizontal tree connector and indented child vertical rail instead of nested boxes.
 */
export const ToggleFeatureRow: React.FC<ToggleFeatureRowProps> = ({
  label,
  enabled,
  onToggle,
  children,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="relative min-w-0">
      {/* Horizontal branch connector into parent vertical tree rail */}
      <span
        aria-hidden="true"
        className="absolute -left-2.5 top-[17px] w-2 h-px bg-[#2e323d] pointer-events-none"
      />

      <div className="flex items-center justify-between gap-1.5 px-1.5 py-1 min-h-[34px] rounded-md hover:bg-[#1f222a]/80 transition-colors min-w-0">
        <button
          type="button"
          onClick={() => {
            if (children) {
              if (!enabled) {
                onToggle(true);
                setExpanded(true);
              } else {
                setExpanded((v) => !v);
              }
            } else {
              onToggle(!enabled);
            }
          }}
          className="flex items-center gap-1.5 text-left min-w-0 flex-1 py-0.5"
        >
          {children ? (
            expanded && enabled ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#e85d2a] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#6c7484] shrink-0" />
            )
          ) : (
            <span className="w-3.5 shrink-0 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3a3f4d]" />
            </span>
          )}
          <span
            className={`text-[11px] truncate ${
              enabled ? 'text-[#eceef2] font-medium' : 'text-[#98a0ae]'
            }`}
          >
            {label}
          </span>
        </button>

        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            const next = e.target.checked;
            onToggle(next);
            if (next && children) setExpanded(true);
          }}
          aria-label={`Toggle ${label}`}
          className="accent-[#e85d2a] cursor-pointer shrink-0"
        />
      </div>

      {enabled && expanded && children && (
        <div className="ml-2 pl-2.5 mt-0.5 mb-1.5 border-l border-[#2a2e38] min-w-0">
          {children}
        </div>
      )}
    </div>
  );
};
