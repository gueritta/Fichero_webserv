import React from 'react';
import { X } from 'lucide-react';
import { LEFT_RAIL_TITLES, type LeftRailTabId } from '../../constants/studioConfig';

export interface LeftFlyoutHostProps {
  activeTab: LeftRailTabId | null;
  onClose: () => void;
  renderSheetSetup: (isSheet: boolean) => React.ReactNode;
  renderAddPalette: (isSheet: boolean) => React.ReactNode;
  renderCatalogue: (isSheet: boolean) => React.ReactNode;
  renderSnippets: (isSheet: boolean) => React.ReactNode;
}

export const LeftFlyoutHost: React.FC<LeftFlyoutHostProps> = ({
  activeTab,
  onClose,
  renderSheetSetup,
  renderAddPalette,
  renderCatalogue,
  renderSnippets,
}) => {
  if (!activeTab) return null;

  const renderContent = (isSheet: boolean) => {
    switch (activeTab) {
      case 'sheet':
        return renderSheetSetup(isSheet);
      case 'add':
        return renderAddPalette(isSheet);
      case 'catalogue':
        return renderCatalogue(isSheet);
      case 'snippets':
        return renderSnippets(isSheet);
    }
  };

  return (
    <>
      {/* Desktop Left Flyout Drawer (Sheet | Add | Catalogue | Snippets) */}
      {activeTab === 'add' && (
        <>
          <div className="hidden min-[900px]:block fixed inset-0 z-30" onClick={onClose} />
          <div className="hidden min-[900px]:block absolute left-2 top-2.5 z-40">
            {renderAddPalette(false)}
          </div>
        </>
      )}
      {activeTab === 'sheet' && (
        <div className="hidden min-[900px]:flex z-10">{renderSheetSetup(false)}</div>
      )}
      {activeTab === 'snippets' && (
        <div className="hidden min-[900px]:flex z-10">{renderSnippets(false)}</div>
      )}
      {activeTab === 'catalogue' && (
        <>
          <div className="hidden min-[900px]:block fixed inset-0 z-30" onClick={onClose} />
          <div className="hidden min-[900px]:block absolute left-2 top-2.5 z-40 w-[300px] max-h-[80dvh] overflow-y-auto rounded-xl bg-[#17181c] border border-[#2f333d] shadow-2xl p-3">
            {renderCatalogue(false)}
          </div>
        </>
      )}

      {/* Mobile/Narrow Left Drawer Overlay (< 900px) */}
      <div
        className="min-[900px]:hidden fixed inset-0 z-40 flex flex-col justify-end bg-black/60"
        onClick={onClose}
      >
        <div
          className="w-full max-h-[78dvh] flex flex-col rounded-t-2xl bg-[#17181c] border-t border-[#2f333d] shadow-2xl overflow-hidden pb-safe animate-sheet-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 pt-2 pb-1.5 px-4 border-b border-[#292c34]">
            <div className="w-10 h-1 rounded-full bg-[#3a3e49] mx-auto mb-2" />
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#eceef2]">
                {LEFT_RAIL_TITLES[activeTab]}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 -mr-1 rounded-md text-[#98a0ae] hover:text-white hover:bg-[#262932]"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {renderContent(true)}
        </div>
      </div>
    </>
  );
};
