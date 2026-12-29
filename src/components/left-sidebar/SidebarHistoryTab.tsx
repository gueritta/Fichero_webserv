import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { HistoryNode } from '../../types/studio';

export interface SidebarHistoryTabProps {
  orderedHistory: HistoryNode[];
  activeHistoryId: string | null;
  onRestoreHistoryNode: (node: HistoryNode) => void;
}

export const SidebarHistoryTab: React.FC<SidebarHistoryTabProps> = ({
  orderedHistory,
  activeHistoryId,
  onRestoreHistoryNode,
}) => {
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-[#98a0ae] leading-snug">
        Branch-safe snapshots. Restoring an earlier state never erases newer branches.
      </p>
      {orderedHistory.length === 0 ? (
        <div className="py-8 text-center text-[12px] text-[#7f8796]">Edit the label to create snapshots.</div>
      ) : (
        <div className="space-y-1.5">
          {orderedHistory.map((node) => {
            const isActive = node.id === activeHistoryId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onRestoreHistoryNode(node)}
                className={`w-full p-2 rounded-lg border flex items-center gap-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60'
                    : 'bg-[#1e2026] border-[#292c34] hover:border-[#3b404d]'
                }`}
              >
                <div className="w-10 h-8 shrink-0 rounded bg-white border border-[#3a3e49] overflow-hidden flex items-center justify-center">
                  {node.thumbUrl ? (
                    <img src={node.thumbUrl} alt="" className="max-w-full max-h-full ink-crisp" />
                  ) : (
                    <RotateCcw className="w-3 h-3 text-[#7f8796]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#eceef2] truncate">
                    {node.label}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[#7f8796]">
                    {new Date(node.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                    {isActive ? ' · current' : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
