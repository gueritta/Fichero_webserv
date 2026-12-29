import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { HistoryNode } from '../../types/studio';

export interface TopPanelHistoryTabProps {
  orderedHistory: HistoryNode[];
  activeHistoryId: string | null;
  onRestoreHistoryNode: (node: HistoryNode) => void;
}

export const TopPanelHistoryTab: React.FC<TopPanelHistoryTabProps> = ({
  orderedHistory,
  activeHistoryId,
  onRestoreHistoryNode,
}) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 bg-[#141519]">
      {orderedHistory.length === 0 ? (
        <div className="py-6 text-center text-[12px] text-[#7f8796]">Edit the label to capture snapshots.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {orderedHistory.map((node) => {
            const isActive = node.id === activeHistoryId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onRestoreHistoryNode(node)}
                className={`p-2 rounded-lg border flex items-center gap-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-[#e85d2a]/15 border-[#e85d2a]/60'
                    : 'bg-[#1c1e24] border-[#292c34] hover:border-[#3b404d]'
                }`}
              >
                <div className="w-11 h-9 shrink-0 rounded bg-white border border-[#3a3e49] overflow-hidden flex items-center justify-center">
                  {node.thumbUrl ? (
                    <img src={node.thumbUrl} alt="" className="max-w-full max-h-full ink-crisp" />
                  ) : (
                    <RotateCcw className="w-3 h-3 text-[#7f8796]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#eceef2] truncate">{node.label}</div>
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
