import React from 'react';
import { Bug } from 'lucide-react';

export interface DebugModeCardProps {
  debugMode: boolean;
  onChangeDebugMode: (enabled: boolean) => void;
}

export const DebugModeCard: React.FC<DebugModeCardProps> = ({ debugMode, onChangeDebugMode }) => {
  return (
    <section
      className={`rounded-xl border p-4 space-y-3 transition-colors ${
        debugMode ? 'bg-amber-500/10 border-amber-500/45' : 'bg-[#1c1e24] border-[#292c34]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Bug className={`w-4 h-4 shrink-0 ${debugMode ? 'text-amber-300' : 'text-[#8e96a6]'}`} />
          <div className="min-w-0">
            <h3 className="text-[12.5px] font-semibold text-[#eceef2]">Debug Mode</h3>
            <p className="text-[11px] text-[#8e96a6]">
              Display all menus, sub-tabs, print states, and conditional items regardless of connection or job context.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={debugMode}
          onClick={() => onChangeDebugMode(!debugMode)}
          className={`shrink-0 min-h-[34px] px-3.5 rounded-full text-[11.5px] font-mono font-semibold border transition-colors ${
            debugMode
              ? 'bg-amber-400 text-[#111214] border-amber-200'
              : 'bg-[#111214] text-[#98a0ae] border-[#343844] hover:text-white hover:border-[#4c5264]'
          }`}
        >
          {debugMode ? 'ON' : 'OFF'}
        </button>
      </div>
    </section>
  );
};
