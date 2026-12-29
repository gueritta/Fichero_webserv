import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Snippet } from '../../types/studio';

export interface SidebarSnippetsTabProps {
  snippets: Snippet[];
  onInsertSnippet: (snippet: Snippet) => void;
  onDeleteSnippet: (id: string) => void;
}

export const SidebarSnippetsTab: React.FC<SidebarSnippetsTabProps> = ({
  snippets,
  onInsertSnippet,
  onDeleteSnippet,
}) => {
  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[#98a0ae] leading-snug">
        Select any element on the canvas and click the bookmark icon to save reusable label blocks locally.
      </p>
      {snippets.length === 0 ? (
        <div className="py-8 text-center text-[12px] text-[#7f8796]">No saved snippets yet.</div>
      ) : (
        <div className="space-y-2">
          {snippets.map((sn) => (
            <div
              key={sn.id}
              className="p-2.5 rounded-lg bg-[#1e2026] border border-[#2b2e37] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[#eceef2] truncate">{sn.name}</div>
                <div className="text-[10px] text-[#7f8796] font-mono">
                  {sn.elements.length} {sn.elements.length === 1 ? 'element' : 'elements'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onInsertSnippet(sn)}
                  className="min-w-[36px] min-h-[36px] rounded-lg bg-[#2a2d36] hover:bg-[#e85d2a] text-white transition-colors flex items-center justify-center"
                  title="Insert snippet"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSnippet(sn.id)}
                  className="min-w-[36px] min-h-[36px] rounded-lg text-[#7f8796] hover:text-[#e85d2a] hover:bg-[#e85d2a]/10 transition-colors flex items-center justify-center"
                  title="Delete snippet"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
