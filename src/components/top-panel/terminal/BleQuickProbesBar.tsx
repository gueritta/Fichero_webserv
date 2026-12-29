import React from 'react';
import { BookOpen, ChevronDown, ChevronUp, Play } from 'lucide-react';
import { PROTOCOL_REFERENCE_URL, QUICK_PROBES, type QuickProbeConfig } from '../../../constants/machineConfig';

export interface BleQuickProbesBarProps {
  connected: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onTriggerProbe: (probe: QuickProbeConfig) => void;
}

export const BleQuickProbesBar: React.FC<BleQuickProbesBarProps> = ({
  connected,
  collapsed,
  onToggleCollapse,
  onTriggerProbe,
}) => (
  <div className="shrink-0 border-b border-[#1d2028] bg-[#101216] px-2.5 sm:px-3 py-1 flex items-center gap-2">
    <button
      type="button"
      onClick={onToggleCollapse}
      className="shrink-0 inline-flex items-center gap-1 text-[10px] text-[#7f8796] hover:text-[#e4e7ee] whitespace-nowrap py-0.5"
      title={collapsed ? 'Show quick probes' : 'Hide quick probes'}
    >
      <span>Probes</span>
      {collapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
    </button>

    {!collapsed ? (
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
        {QUICK_PROBES.map((probe) => (
          <button
            key={probe.label}
            type="button"
            onClick={() => onTriggerProbe(probe)}
            title={`${probe.label}: ${probe.hex}${connected ? ' (Send)' : ' (Preview)'}`}
            className="px-2 py-0.5 rounded bg-[#171921] hover:bg-[#232734] border border-[#252933] text-[10.5px] text-[#d5d9e2] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Play className="w-2.5 h-2.5 text-[#e85d2a] shrink-0" />
            <span>{probe.label}</span>
          </button>
        ))}
      </div>
    ) : (
      <span className="flex-1 min-w-0 text-[10px] text-[#6d7584] truncate">
        {QUICK_PROBES.length} one-tap probes ({connected ? 'live send' : 'offline preview'})
      </span>
    )}

    <a
      href={PROTOCOL_REFERENCE_URL}
      target="_blank"
      rel="noopener noreferrer"
      title={`Protocol reference bookmark (${PROTOCOL_REFERENCE_URL} · local copy in docs/fichero-protocol-re/)`}
      className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#252933] bg-[#14171f] hover:bg-[#1e222d] text-[10px] text-[#8e96a6] hover:text-[#e4e7ee] whitespace-nowrap transition-colors"
    >
      <BookOpen className="w-2.5 h-2.5 text-sky-400 shrink-0" />
      <span className="hidden sm:inline">6181 Spec</span>
    </a>
  </div>
);
