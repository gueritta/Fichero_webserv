import React from 'react';
import type {
  HistoryNode,
  LabelScene,
  LeftTab,
  PrintJob,
  ServerAssetRecord,
  Snippet,
} from '../types/studio';
import { SIDEBAR_TABS } from './left-sidebar/sidebarConfig';
import { SidebarAddTab, type AddElementKind } from './left-sidebar/SidebarAddTab';
import { SidebarLabelTab } from './left-sidebar/SidebarLabelTab';
import { SidebarSnippetsTab } from './left-sidebar/SidebarSnippetsTab';
import { SidebarHistoryTab } from './left-sidebar/SidebarHistoryTab';
import { SidebarQueueTab } from './left-sidebar/SidebarQueueTab';

interface LeftSidebarProps {
  activeTab: LeftTab;
  scene: LabelScene;
  snippets: Snippet[];
  historyNodes: HistoryNode[];
  activeHistoryId: string | null;
  jobs: PrintJob[];
  onTabChange: (tab: LeftTab) => void;
  onAddElement: (kind: AddElementKind) => void;
  onUploadImage: (file: File) => void;
  onUploadSvgFile?: (file: File) => void;
  onUploadMarkdownFile?: (file: File) => void;
  onUploadFontFile?: (file: File) => void;
  serverAssets?: ServerAssetRecord[];
  unreferencedAssetCount?: number;
  onRunAssetGc?: () => void;
  onInsertSamplePhoto: () => void;
  onUpdateScene: (patch: Partial<LabelScene>, historyLabel?: string) => void;
  onTrimHeight: () => void;
  onInsertSnippet: (snippet: Snippet) => void;
  onDeleteSnippet: (id: string) => void;
  onRestoreHistoryNode: (node: HistoryNode) => void;
  onRepeatJob: (job: PrintJob) => void;
  onDeleteJob: (id: string) => void;
  onClearJobs: () => void;
  isSheet?: boolean;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  scene,
  snippets,
  historyNodes,
  activeHistoryId,
  jobs,
  onTabChange,
  onAddElement,
  onUploadImage,
  onUploadSvgFile,
  onUploadMarkdownFile,
  onUploadFontFile,
  serverAssets = [],
  unreferencedAssetCount = 0,
  onRunAssetGc,
  onInsertSamplePhoto,
  onUpdateScene,
  onTrimHeight,
  onInsertSnippet,
  onDeleteSnippet,
  onRestoreHistoryNode,
  onRepeatJob,
  onDeleteJob,
  onClearJobs,
  isSheet = false,
}) => {
  // Compute branch-safe history listing (most recent first)
  const orderedHistory = [...historyNodes].reverse();

  return (
    <aside
      className={
        isSheet
          ? 'w-full flex-1 flex flex-col min-h-0 bg-[#17181c]'
          : 'w-[258px] shrink-0 border-r border-[#292c34] bg-[#17181c] flex flex-col min-h-0'
      }
    >
      {/* Compact segmented tab bar */}
      <div className="p-2.5 border-b border-[#292c34]">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#111214] border border-[#262932]">
          {SIDEBAR_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`${
                isSheet ? 'min-h-[42px] text-[11.5px]' : 'min-h-[34px] text-[10.5px]'
              } font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-[#262932] text-white'
                  : 'text-[#8e96a6] hover:text-[#eceef2]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {activeTab === 'add' && (
          <SidebarAddTab
            onAddElement={onAddElement}
            onUploadImage={onUploadImage}
            onUploadSvgFile={onUploadSvgFile}
            onUploadMarkdownFile={onUploadMarkdownFile}
            onInsertSamplePhoto={onInsertSamplePhoto}
          />
        )}

        {activeTab === 'label' && (
          <SidebarLabelTab
            scene={scene}
            serverAssets={serverAssets}
            unreferencedAssetCount={unreferencedAssetCount}
            onUpdateScene={onUpdateScene}
            onTrimHeight={onTrimHeight}
            onUploadFontFile={onUploadFontFile}
            onRunAssetGc={onRunAssetGc}
          />
        )}

        {activeTab === 'snippets' && (
          <SidebarSnippetsTab
            snippets={snippets}
            onInsertSnippet={onInsertSnippet}
            onDeleteSnippet={onDeleteSnippet}
          />
        )}

        {activeTab === 'history' && (
          <SidebarHistoryTab
            orderedHistory={orderedHistory}
            activeHistoryId={activeHistoryId}
            onRestoreHistoryNode={onRestoreHistoryNode}
          />
        )}

        {activeTab === 'queue' && (
          <SidebarQueueTab
            jobs={jobs}
            onRepeatJob={onRepeatJob}
            onDeleteJob={onDeleteJob}
            onClearJobs={onClearJobs}
          />
        )}
      </div>
    </aside>
  );
};
