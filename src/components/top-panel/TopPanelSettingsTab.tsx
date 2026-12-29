import React from 'react';
import type { DitherMode, FontRef, PreviewQuality, ServerAssetRecord } from '../../types/studio';
import { AssetsManagerCard } from './settings/AssetsManagerCard';
import { DebugModeCard } from './settings/DebugModeCard';
import { DitherSettingCard } from './settings/DitherSettingCard';
import { PreviewQualityCard } from './settings/PreviewQualityCard';

export interface TopPanelSettingsTabProps {
  defaultDither: DitherMode;
  sceneDither: DitherMode;
  previewQuality: PreviewQuality;
  debugMode: boolean;
  serverAssets: ServerAssetRecord[];
  unreferencedAssetCount: number;
  onChangeDefaultDither: (mode: DitherMode) => void;
  onChangePreviewQuality: (quality: PreviewQuality) => void;
  onChangeDebugMode: (enabled: boolean) => void;
  onUploadFont: (file: File) => Promise<FontRef | null>;
  onUploadImage: (file: File) => Promise<void>;
  onRunAssetGc: () => void;
}

export const TopPanelSettingsTab: React.FC<TopPanelSettingsTabProps> = ({
  defaultDither,
  sceneDither,
  previewQuality,
  debugMode,
  serverAssets,
  unreferencedAssetCount,
  onChangeDefaultDither,
  onChangePreviewQuality,
  onChangeDebugMode,
  onUploadFont,
  onUploadImage,
  onRunAssetGc,
}) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 bg-[#141519]">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="pb-2 border-b border-[#23262e]">
          <h2 className="text-[14px] font-semibold text-[#eceef2]">Software Settings</h2>
          <p className="text-[11.5px] text-[#8e96a6] mt-0.5">
            Global studio defaults and stored asset management.
          </p>
        </div>

        <DitherSettingCard
          defaultDither={defaultDither}
          sceneDither={sceneDither}
          onChangeDefaultDither={onChangeDefaultDither}
        />

        <PreviewQualityCard
          previewQuality={previewQuality}
          onChangePreviewQuality={onChangePreviewQuality}
        />

        <AssetsManagerCard
          serverAssets={serverAssets}
          unreferencedAssetCount={unreferencedAssetCount}
          onUploadFont={onUploadFont}
          onUploadImage={onUploadImage}
          onRunAssetGc={onRunAssetGc}
        />

        <DebugModeCard debugMode={debugMode} onChangeDebugMode={onChangeDebugMode} />
      </div>
    </div>
  );
};
