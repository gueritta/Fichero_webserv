import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, ScanEye } from 'lucide-react';
import type { CounterElement } from '../../types/studio';
import { resolveCounterText } from '../../engine/thermalEngine';
import type { SplitStripPreview } from '../../hooks/usePrintPreviewRenderer';
import type { SplitPlan } from '../../utils/printSplitPdf';

const MAX_RENDERED_COPY_CARDS = 24;

type SplitViewMode = 'pages' | 'full';

interface PreviewPageItem {
  key: string;
  label: string;
  shortLabel: string;
  sublabel: string;
  imageUrl: string | null;
  copyIndex?: number;
}

export interface PrintReviewPreviewPaneProps {
  busy: boolean;
  previewDataUrl: string | null;
  splitEnabled: boolean;
  splitPlan: SplitPlan;
  stripPreviews: SplitStripPreview[];
  copyPreviewUrls: Record<number, string>;
  labelSizeMm: { w: number; h: number };
  renderedDots?: { w: number; h: number };
  counterEl: CounterElement | null;
  copies: number;
  previewCopyIdx: number;
  serialNumber: string | null;
  onChangePreviewCopyIdx: (idx: number) => void;
}

export const PrintReviewPreviewPane: React.FC<PrintReviewPreviewPaneProps> = ({
  busy,
  previewDataUrl,
  splitEnabled,
  splitPlan,
  stripPreviews,
  copyPreviewUrls,
  labelSizeMm,
  renderedDots,
  counterEl,
  copies,
  previewCopyIdx,
  serialNumber,
  onChangePreviewCopyIdx,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [splitViewMode, setSplitViewMode] = useState<SplitViewMode>('pages');

  // Strictly printable pages — NEVER mixes the full overview contact sheet into the page list
  const pages = useMemo<PreviewPageItem[]>(() => {
    if (splitEnabled) {
      return stripPreviews.map((strip) => ({
        key: `strip-${strip.index}`,
        label: `Page ${strip.index + 1} of ${stripPreviews.length}`,
        shortLabel: `${strip.index + 1}`,
        sublabel: `${strip.widthMm.toFixed(1)} × ${strip.heightMm.toFixed(1)} mm · ${strip.widthDots}×${strip.heightDots} dots`,
        imageUrl: strip.url,
      }));
    }

    const dimsSuffix = renderedDots
      ? `${labelSizeMm.w} × ${labelSizeMm.h} mm · ${renderedDots.w}×${renderedDots.h} dots`
      : `${labelSizeMm.w} × ${labelSizeMm.h} mm`;

    if (copies > 1) {
      const visibleCount = Math.min(copies, MAX_RENDERED_COPY_CARDS);
      const items: PreviewPageItem[] = [];
      for (let i = 0; i < visibleCount; i++) {
        const counterText = counterEl ? resolveCounterText(counterEl, i, serialNumber) : null;
        items.push({
          key: `copy-${i}`,
          label: `Page ${i + 1} of ${copies}`,
          shortLabel: `${i + 1}`,
          sublabel: counterText
            ? `${counterText} · ${dimsSuffix}`
            : dimsSuffix,
          imageUrl: copyPreviewUrls[i] || previewDataUrl,
          copyIndex: i,
        });
      }
      return items;
    }

    return [
      {
        key: 'single',
        label: 'Full Page Preview',
        shortLabel: '1',
        sublabel: dimsSuffix,
        imageUrl: previewDataUrl,
      },
    ];
  }, [
    splitEnabled,
    stripPreviews,
    copies,
    counterEl,
    serialNumber,
    copyPreviewUrls,
    previewDataUrl,
    labelSizeMm.w,
    labelSizeMm.h,
    renderedDots,
  ]);

  // Reset to first printable page when toggling mode or split count
  useEffect(() => {
    setActivePageIdx(0);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [splitEnabled, splitPlan.splitCount, splitViewMode]);

  // When leaving Split mode, reset view mode back to pages
  useEffect(() => {
    if (!splitEnabled) {
      setSplitViewMode('pages');
    }
  }, [splitEnabled]);

  useEffect(() => {
    if (activePageIdx >= pages.length && pages.length > 0) {
      setActivePageIdx(pages.length - 1);
    }
  }, [activePageIdx, pages.length]);

  const scrollToPage = useCallback(
    (idx: number) => {
      if (pages.length === 0) return;
      const clamped = Math.max(0, Math.min(pages.length - 1, idx));
      setActivePageIdx(clamped);
      const container = scrollerRef.current;
      if (container) {
        container.scrollTo({
          left: clamped * container.clientWidth,
          behavior: 'smooth',
        });
      }
      const target = pages[clamped];
      if (!splitEnabled && target?.copyIndex !== undefined && target.copyIndex !== previewCopyIdx) {
        onChangePreviewCopyIdx(target.copyIndex);
      }
    },
    [pages, splitEnabled, previewCopyIdx, onChangePreviewCopyIdx]
  );

  // Keyboard arrow navigation for printable pages
  useEffect(() => {
    if ((splitEnabled && splitViewMode === 'full') || pages.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollToPage(activePageIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollToPage(activePageIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [splitEnabled, splitViewMode, pages.length, activePageIdx, scrollToPage]);

  // Keep active page pill in sync while horizontally scrolling full-width pages
  const handleScroll = useCallback(() => {
    const container = scrollerRef.current;
    if (!container || container.clientWidth <= 0 || pages.length <= 1) return;
    const idx = Math.max(
      0,
      Math.min(pages.length - 1, Math.round(container.scrollLeft / container.clientWidth))
    );
    if (idx !== activePageIdx) {
      setActivePageIdx(idx);
      const target = pages[idx];
      if (!splitEnabled && target?.copyIndex !== undefined && target.copyIndex !== previewCopyIdx) {
        onChangePreviewCopyIdx(target.copyIndex);
      }
    }
  }, [pages, activePageIdx, splitEnabled, previewCopyIdx, onChangePreviewCopyIdx]);

  const showFullOverview = splitEnabled && splitViewMode === 'full';
  const hasMultiplePages = !showFullOverview && pages.length > 1;
  const hiddenCopiesCount =
    !splitEnabled && copies > MAX_RENDERED_COPY_CARDS ? copies - MAX_RENDERED_COPY_CARDS : 0;

  return (
    <div className="relative flex-1 min-w-0 min-h-[280px] md:min-h-0 flex flex-col bg-[#0e0f12] overflow-hidden">
      {/* Separate Full Preview vs Printable Pages switcher (only in Split mode) */}
      {splitEnabled && (
        <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-[#23262e] bg-[#141519] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-[#0e0f12] border border-[#292c34]">
            <button
              type="button"
              onClick={() => setSplitViewMode('pages')}
              className={`min-h-[30px] px-3 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                splitViewMode === 'pages'
                  ? 'bg-[#e85d2a] text-white'
                  : 'text-[#98a0ae] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Printable Pages ({stripPreviews.length || splitPlan.splitCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setSplitViewMode('full')}
              className={`min-h-[30px] px-3 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                splitViewMode === 'full'
                  ? 'bg-[#262932] text-white'
                  : 'text-[#98a0ae] hover:text-white'
              }`}
            >
              <ScanEye className="w-3.5 h-3.5" />
              <span>Full Preview</span>
            </button>
          </div>

          <span className="text-[11px] font-mono tabular-nums text-[#8e96a6]">
            {splitViewMode === 'full'
              ? 'Reference layout only · not a printed page'
              : `Viewing page ${activePageIdx + 1} / ${Math.max(1, pages.length)} · ${splitPlan.pageWidthMm.toFixed(1)}×${splitPlan.stripHeightMm.toFixed(1)} mm`}
          </span>
        </div>
      )}

      {/* VIEW 1: Dedicated Full Stitched Preview (separate from printable split pages) */}
      {showFullOverview ? (
        <div className="flex-1 min-h-0 w-full overflow-auto p-4 sm:p-6 flex flex-col items-center gap-3">
          {busy && !previewDataUrl ? (
            <div className="flex-1 flex items-center justify-center">
              <span className="text-[12.5px] text-[#98a0ae]">Rendering full stitched preview…</span>
            </div>
          ) : previewDataUrl ? (
            <>
              <div className="w-full flex flex-col items-center gap-2.5 pb-6">
                <div className="text-[11.5px] text-[#a2a8b4] font-mono tabular-nums text-center">
                  Stitched reference · {splitPlan.totalWidthMm.toFixed(1)} × {splitPlan.stripHeightMm.toFixed(1)} mm ({splitPlan.splitCount} vertical strips shown with cut seams)
                </div>
                <img
                  src={previewDataUrl}
                  alt="Full stitched reference preview"
                  draggable={false}
                  className="w-full h-auto block bg-white shadow-2xl border border-[#2b2e37] ink-crisp"
                />
              </div>
            </>
          ) : null}
        </div>
      ) : (
        /* VIEW 2: Full-width-per-page scrollable carousel (printable pages / strips only) */
        <>
          <div
            ref={scrollerRef}
            onScroll={handleScroll}
            className={`flex-1 min-h-0 w-full flex ${
              hasMultiplePages
                ? 'overflow-x-auto overflow-y-hidden snap-x snap-mandatory scroll-smooth'
                : 'overflow-x-hidden overflow-y-auto'
            }`}
          >
            {busy && !previewDataUrl ? (
              <div className="w-full h-full flex items-center justify-center">
                <span className="text-[12.5px] text-[#98a0ae]">Rendering native 1-bit raster…</span>
              </div>
            ) : (
              pages.map((page, idx) => {
                const isMissingCounterRender =
                  !splitEnabled &&
                  Boolean(counterEl) &&
                  page.copyIndex !== undefined &&
                  !copyPreviewUrls[page.copyIndex];

                return (
                  <div
                    key={page.key}
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    className="w-full h-full shrink-0 snap-center overflow-y-auto overflow-x-hidden px-4 sm:px-8 py-4 sm:py-6 flex flex-col items-center gap-3"
                  >
                    <div className="shrink-0 w-full flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums">
                      <span className="text-[#eceef2] font-semibold">{page.label}</span>
                      <span className="text-[#8e96a6] truncate">{page.sublabel}</span>
                    </div>

                    <div className="w-full pb-6 flex justify-center">
                      {page.imageUrl ? (
                        <img
                          src={page.imageUrl}
                          alt={page.label}
                          draggable={false}
                          className={`w-full h-auto block bg-white shadow-2xl border border-[#2b2e37] ink-crisp ${
                            isMissingCounterRender ? 'opacity-60' : ''
                          }`}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}

            {hiddenCopiesCount > 0 && (
              <div className="w-full h-full shrink-0 snap-center px-6 py-10 flex items-center justify-center">
                <div className="w-full max-w-md rounded-xl border border-dashed border-[#343844] bg-[#14151a] flex flex-col items-center justify-center gap-1.5 text-center p-8">
                  <span className="text-[15px] font-semibold text-[#eceef2] tabular-nums">
                    +{hiddenCopiesCount} more copies
                  </span>
                  <span className="text-[12px] text-[#8e96a6]">
                    Preview displays the first {MAX_RENDERED_COPY_CARDS} of {copies} copies. All {copies} copies are included when printing or exporting.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Floating Left / Right navigation arrows */}
          {hasMultiplePages && (
            <>
              <button
                type="button"
                disabled={activePageIdx <= 0}
                onClick={() => scrollToPage(activePageIdx - 1)}
                aria-label="Previous page"
                title="Previous page (←)"
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#1b1d24]/92 hover:bg-[#2a2e39] border border-[#3a3f4d] text-white flex items-center justify-center shadow-xl disabled:opacity-25 transition-colors z-10"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={activePageIdx >= pages.length - 1}
                onClick={() => scrollToPage(activePageIdx + 1)}
                aria-label="Next page"
                title="Next page (→)"
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#1b1d24]/92 hover:bg-[#2a2e39] border border-[#3a3f4d] text-white flex items-center justify-center shadow-xl disabled:opacity-25 transition-colors z-10"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </>
      )}

      {/* Bottom page selector strip & counter copy scrubber */}
      {(!showFullOverview && hasMultiplePages) || (splitEnabled && counterEl && copies > 1) ? (
        <div className="shrink-0 px-3 sm:px-4 py-2 border-t border-[#23262e] bg-[#141519] flex flex-wrap items-center justify-between gap-2">
          {!showFullOverview && hasMultiplePages && (
            <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
              {pages.map((page, idx) => (
                <button
                  key={page.key}
                  type="button"
                  onClick={() => scrollToPage(idx)}
                  className={`min-w-[30px] h-7 px-2 rounded-md text-[11px] font-mono tabular-nums transition-colors shrink-0 ${
                    idx === activePageIdx
                      ? 'bg-[#e85d2a] text-white font-semibold'
                      : 'bg-[#1f2229] text-[#a2a8b4] hover:text-white hover:bg-[#2a2e38]'
                  }`}
                >
                  {page.shortLabel}
                </button>
              ))}
            </div>
          )}

          {splitEnabled && counterEl && copies > 1 && (
            <div className="flex items-center gap-2 text-[11.5px] text-[#d5d9e2] ml-auto">
              <button
                type="button"
                disabled={previewCopyIdx === 0}
                onClick={() => onChangePreviewCopyIdx(Math.max(0, previewCopyIdx - 1))}
                aria-label="Previous copy"
                className="p-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums">
                Copy {previewCopyIdx + 1} / {copies}:{' '}
                {resolveCounterText(counterEl, previewCopyIdx, serialNumber)}
              </span>
              <button
                type="button"
                disabled={previewCopyIdx >= copies - 1}
                onClick={() => onChangePreviewCopyIdx(Math.min(copies - 1, previewCopyIdx + 1))}
                aria-label="Next copy"
                className="p-1 rounded bg-[#1e2026] hover:bg-[#2a2d36] disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
