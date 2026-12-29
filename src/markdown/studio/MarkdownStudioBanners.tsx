import React from 'react';
import { AlertCircle, Eye, FileText, SlidersHorizontal, Sparkles } from 'lucide-react';

export type ViewPaneMode = 'split' | 'source' | 'preview' | 'style';

export interface MarkdownStudioBannersProps {
  fileError: string | null;
  autoConvertBanner: { features: string[]; dismissed: boolean } | null;
  convertEnabled: boolean;
  mobilePane: ViewPaneMode;
  onDismissFileError: () => void;
  onEnableConvertFromBanner: () => void;
  onDismissBanner: () => void;
  onChangeMobilePane: (pane: ViewPaneMode) => void;
}

export const MarkdownStudioBanners: React.FC<MarkdownStudioBannersProps> = ({
  fileError,
  autoConvertBanner,
  convertEnabled,
  mobilePane,
  onDismissFileError,
  onEnableConvertFromBanner,
  onDismissBanner,
  onChangeMobilePane,
}) => (
  <>
    {/* File validation error alert */}
    {fileError && (
      <div className="px-4 py-2 bg-[#2a1c1c] border-b border-[#6e3333] text-[12px] text-[#f5b7b7] flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          {fileError}
        </span>
        <button type="button" onClick={onDismissFileError} className="text-[11px] underline">
          Dismiss
        </button>
      </div>
    )}

    {/* Auto-detected Markdown syntax banner */}
    {autoConvertBanner && !autoConvertBanner.dismissed && (
      <div className="px-4 py-2 bg-[#1c2028] border-b border-[#323846] text-[12px] text-[#d5d9e2] flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#e85d2a]" />
          Markdown detected: <span className="text-[#eceef2] font-medium">{autoConvertBanner.features.join(', ')}</span>
        </span>
        <div className="flex items-center gap-2">
          {!convertEnabled && (
            <button
              type="button"
              onClick={onEnableConvertFromBanner}
              className="px-2.5 py-0.5 rounded bg-[#e85d2a] text-white text-[11px] font-medium"
            >
              Convert now
            </button>
          )}
          <button
            type="button"
            onClick={onDismissBanner}
            className="text-[11px] text-[#98a0ae] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      </div>
    )}

    {/* Mobile View Switcher (< lg) */}
    <div className="lg:hidden grid grid-cols-3 border-b border-[#292c34] bg-[#141519]">
      {(
        [
          { id: 'source', label: 'Source', icon: FileText },
          { id: 'preview', label: 'Preview', icon: Eye },
          { id: 'style', label: 'Style', icon: SlidersHorizontal },
        ] as const
      ).map((t) => {
        const Icon = t.icon;
        const active = mobilePane === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeMobilePane(t.id)}
            className={`h-11 flex items-center justify-center gap-1.5 text-[12px] font-medium border-b-2 transition-colors ${
              active ? 'border-[#e85d2a] text-white' : 'border-transparent text-[#98a0ae]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {t.label}
          </button>
        );
      })}
    </div>
  </>
);
