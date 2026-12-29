import React from 'react';
import type {
  BarcodeElement,
  CounterElement,
  FontRef,
  ImageElement,
  ImageToolTab,
  LabelScene,
  MarkdownElement,
  RulerElement,
  SceneElement,
  ServerAssetRecord,
  ShapeElement,
  SvgElement,
  TextElement,
} from '../../types/studio';
import { MarkdownElementInspector } from '../MarkdownElementInspector';
import { SvgElementInspector } from '../SvgElementInspector';
import { SectionAccordion } from './InspectorPrimitives';
import { TextCounterEditor } from './editors/TextCounterEditor';
import { BarcodeEditor } from './editors/BarcodeEditor';
import { ShapeEditor } from './editors/ShapeEditor';
import { RulerEditor } from './editors/RulerEditor';
import { ImageEditor } from './editors/ImageEditor';

export interface ContentDataSectionProps {
  el: SceneElement;
  scene: LabelScene;
  open: boolean;
  onToggle: () => void;
  serialNumber: string | null;
  histogram?: number[];
  serverFonts: ServerAssetRecord[];
  imageToolTab: ImageToolTab;
  cropMode: boolean;
  cutoutMode: boolean;
  eraserMode: boolean;
  eraserSizePx: number;
  eraserRestore: boolean;
  onImageToolTabChange: (tab: ImageToolTab) => void;
  onChangeElement: (id: string, patch: Partial<SceneElement>, commit?: boolean, historyLabel?: string) => void;
  onToggleCrop: (v: boolean) => void;
  onToggleCutout: (v: boolean) => void;
  onToggleEraser: (v: boolean) => void;
  onChangeEraserSize: (v: number) => void;
  onChangeEraserRestore: (v: boolean) => void;
  onPromoteOverlayToText: (imgEl: ImageElement) => void;
  onReplaceImage: (id: string, file: File) => void;
  onUploadFont?: (file: File) => Promise<FontRef | null>;
  onToast: (msg: string) => void;
}

export const ContentDataSection: React.FC<ContentDataSectionProps> = ({
  el,
  scene,
  open,
  onToggle,
  serialNumber,
  histogram,
  serverFonts,
  imageToolTab,
  cropMode,
  cutoutMode,
  eraserMode,
  eraserSizePx,
  eraserRestore,
  onImageToolTabChange,
  onChangeElement,
  onToggleCrop,
  onToggleCutout,
  onToggleEraser,
  onChangeEraserSize,
  onChangeEraserRestore,
  onPromoteOverlayToText,
  onReplaceImage,
  onUploadFont,
  onToast,
}) => (
  <SectionAccordion
    title="Content & Data"
    badge={el.type.toUpperCase()}
    open={open}
    onToggle={onToggle}
  >
    {(el.type === 'text' || el.type === 'counter') && (
      <TextCounterEditor
        el={el as TextElement | CounterElement}
        serialNumber={serialNumber}
        serverFonts={serverFonts}
        onChangeElement={onChangeElement}
        onUploadFont={onUploadFont}
      />
    )}

    {el.type === 'barcode' && (
      <BarcodeEditor el={el as BarcodeElement} onChangeElement={onChangeElement} />
    )}

    {el.type === 'shape' && (
      <ShapeEditor el={el as ShapeElement} onChangeElement={onChangeElement} />
    )}

    {el.type === 'ruler' && (
      <RulerEditor
        el={el as RulerElement}
        labelWidthMm={scene.label.w}
        onChangeElement={onChangeElement}
      />
    )}

    {el.type === 'markdown' && (
      <MarkdownElementInspector
        el={el as MarkdownElement}
        serverFonts={serverFonts}
        onChange={(patch, commit, label) => onChangeElement(el.id, patch, commit, label)}
        onUploadFont={onUploadFont}
        onToast={onToast}
      />
    )}

    {el.type === 'svg' && (
      <SvgElementInspector
        el={el as SvgElement}
        labelDither={scene.dither}
        density={scene.density}
        onChange={(patch, commit, label) => onChangeElement(el.id, patch, commit, label)}
        onToast={onToast}
      />
    )}

    {el.type === 'image' && (
      <ImageEditor
        el={el as ImageElement}
        scene={scene}
        histogram={histogram}
        imageToolTab={imageToolTab}
        cropMode={cropMode}
        cutoutMode={cutoutMode}
        eraserMode={eraserMode}
        eraserSizePx={eraserSizePx}
        eraserRestore={eraserRestore}
        onImageToolTabChange={onImageToolTabChange}
        onChangeElement={onChangeElement}
        onToggleCrop={onToggleCrop}
        onToggleCutout={onToggleCutout}
        onToggleEraser={onToggleEraser}
        onChangeEraserSize={onChangeEraserSize}
        onChangeEraserRestore={onChangeEraserRestore}
        onPromoteOverlayToText={onPromoteOverlayToText}
        onReplaceImage={onReplaceImage}
      />
    )}
  </SectionAccordion>
);
