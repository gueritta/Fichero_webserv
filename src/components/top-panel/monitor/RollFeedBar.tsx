import React from 'react';
import { ArrowDown, ArrowUp, Loader2, ScrollText, Square } from 'lucide-react';
import { LONG_FEED_WARN_MM, ROLL_FEED_OPTIONS } from '../../../constants/machineConfig';
import type { RollFeedState } from '../../../hooks/usePrinterAndQueue';
import { formatLengthMm } from '../../../utils/rollTracker';
import { formatFeedMm } from '../formatters';

export interface RollFeedBarProps {
  remainingMm: number;
  feedMm: number;
  selectedFeedLabel: string;
  rollFeedState: RollFeedState | null;
  isPrinterOnline: boolean;
  canMoveRoll: boolean;
  activeJobPrinting: boolean;
  onChangeFeedMm: (mm: number) => void;
  onFeedRoll: (direction: 'forward' | 'reverse', mm: number) => void;
  onStopFeed: () => void;
  onOpenLinkTab: () => void;
}

export const RollFeedBar: React.FC<RollFeedBarProps> = ({
  remainingMm,
  feedMm,
  selectedFeedLabel,
  rollFeedState,
  isPrinterOnline,
  canMoveRoll,
  activeJobPrinting,
  onChangeFeedMm,
  onFeedRoll,
  onStopFeed,
  onOpenLinkTab,
}) => {
  const isFeeding = Boolean(rollFeedState?.active);
  const feedPct =
    rollFeedState && rollFeedState.targetMm > 0
      ? Math.max(
          2,
          Math.min(100, Math.round((rollFeedState.movedMm / rollFeedState.targetMm) * 100))
        )
      : 0;

  return (
    <div className="relative p-3 sm:px-4 rounded-xl bg-[#141519] border border-[#242731] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1c1f28] border border-[#2b2f3b] flex items-center justify-center shrink-0">
            <ScrollText className="w-4 h-4 text-[#e85d2a]" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="text-[12px] font-semibold text-[#eceef2] whitespace-nowrap">
              Roll Feed
            </div>
            <div className="text-[10.5px] font-mono tabular-nums text-[#7f8796] truncate">
              {formatLengthMm(remainingMm)} left
            </div>
          </div>
        </div>

        {isFeeding && rollFeedState ? (
          <div className="flex items-center gap-2.5 flex-1 sm:flex-initial justify-end min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 text-[#e85d2a] animate-spin shrink-0" />
              <span className="text-[11.5px] font-medium text-[#eceef2] truncate font-mono tabular-nums">
                {rollFeedState.direction === 'forward' ? 'Unrolling' : 'Retracting'}{' '}
                {formatFeedMm(rollFeedState.movedMm)} / {formatFeedMm(rollFeedState.targetMm)}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#8e96a6] shrink-0">
                {feedPct}%
              </span>
            </div>
            <button
              type="button"
              onClick={onStopFeed}
              className="min-h-[38px] px-3.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-red-200 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            <button
              type="button"
              onClick={() => onFeedRoll('reverse', feedMm)}
              disabled={!canMoveRoll}
              title={
                !isPrinterOnline
                  ? 'Connect printer to retract roll'
                  : activeJobPrinting
                  ? 'Wait for or abort active job before moving roll'
                  : `Retract roll ${selectedFeedLabel} (ESC K)`
              }
              className="min-h-[38px] px-3 sm:px-4 rounded-lg bg-[#1d2028] hover:bg-[#282c36] active:bg-[#313644] disabled:opacity-45 disabled:hover:bg-[#1d2028] border border-[#2f3441] text-[#e6e9f0] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowUp className="w-3.5 h-3.5 text-[#9aa3b2]" />
              <span>Retract</span>
            </button>

            <label className="sr-only" htmlFor="live-roll-feed-qty">
              Roll feed distance
            </label>
            <select
              id="live-roll-feed-qty"
              value={feedMm}
              onChange={(e) => onChangeFeedMm(Number(e.target.value))}
              aria-label="Roll feed distance"
              className="min-h-[38px] pl-3 pr-7 rounded-lg bg-[#0d0e11] hover:border-[#414758] focus:border-[#e85d2a] focus:outline-none border border-[#2f3441] text-[12px] font-mono tabular-nums font-semibold text-[#eceef2] cursor-pointer transition-colors"
            >
              {ROLL_FEED_OPTIONS.map((opt) => (
                <option key={opt.mm} value={opt.mm} className="bg-[#141519] text-[#eceef2]">
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onFeedRoll('forward', feedMm)}
              disabled={!canMoveRoll}
              title={
                !isPrinterOnline
                  ? 'Connect printer to unroll paper'
                  : activeJobPrinting
                  ? 'Wait for or abort active job before moving roll'
                  : `Unroll paper ${selectedFeedLabel} (ESC J)`
              }
              className="min-h-[38px] px-3 sm:px-4 rounded-lg bg-[#e85d2a] hover:bg-[#f26c3b] active:bg-[#d9501e] disabled:opacity-45 disabled:hover:bg-[#e85d2a] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Unroll</span>
            </button>
          </div>
        )}
      </div>

      {!isFeeding && !isPrinterOnline && (
        <div className="mt-2 pt-2 border-t border-[#20232b] flex items-center justify-between gap-2 text-[10.5px] text-[#8e96a6]">
          <span>Connect a printer to enable Unroll &amp; Retract.</span>
          <button
            type="button"
            onClick={onOpenLinkTab}
            className="text-[#e85d2a] hover:text-[#f58a5f] font-medium whitespace-nowrap"
          >
            Connect →
          </button>
        </div>
      )}
      {!isFeeding && isPrinterOnline && feedMm >= LONG_FEED_WARN_MM && (
        <div className="mt-2 pt-2 border-t border-[#20232b] text-[10.5px] text-amber-300/90">
          Long feed ({selectedFeedLabel}) selected — Stop button stays available while moving.
        </div>
      )}

      {isFeeding && rollFeedState && (
        <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-[#20232b] overflow-hidden">
          <div
            className="h-full bg-[#e85d2a] transition-all duration-150"
            style={{ width: `${feedPct}%` }}
          />
        </div>
      )}
    </div>
  );
};
