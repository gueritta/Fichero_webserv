import React from 'react';

interface DraftingRulersProps {
  widthMm: number;
  heightMm: number;
  pxPerMm: number;
  activeRect?: { x: number; y: number; w: number; h: number } | null;
}

const RULER_THICKNESS = 22;

export const DraftingRulers: React.FC<DraftingRulersProps> = ({
  widthMm,
  heightMm,
  pxPerMm,
  activeRect,
}) => {
  const widthPx = Math.round(widthMm * pxPerMm);
  const heightPx = Math.round(heightMm * pxPerMm);

  const majorStep = widthMm <= 35 && pxPerMm >= 9 ? 5 : 5;
  const hTicks: number[] = [];
  for (let m = 0; m <= Math.ceil(widthMm); m++) hTicks.push(m);
  const vTicks: number[] = [];
  for (let m = 0; m <= Math.ceil(heightMm); m++) vTicks.push(m);

  const activeX0 = activeRect ? Math.max(0, Math.min(widthPx, activeRect.x * pxPerMm)) : 0;
  const activeX1 = activeRect
    ? Math.max(0, Math.min(widthPx, (activeRect.x + activeRect.w) * pxPerMm))
    : 0;
  const activeY0 = activeRect ? Math.max(0, Math.min(heightPx, activeRect.y * pxPerMm)) : 0;
  const activeY1 = activeRect
    ? Math.max(0, Math.min(heightPx, (activeRect.y + activeRect.h) * pxPerMm))
    : 0;

  return (
    <>
      {/* Corner unit square */}
      <div
        className="absolute flex items-center justify-center text-[9px] font-mono text-[#7c8494] bg-[#16181c] border-r border-b border-[#292c34] select-none pointer-events-none"
        style={{
          top: -RULER_THICKNESS,
          left: -RULER_THICKNESS,
          width: RULER_THICKNESS,
          height: RULER_THICKNESS,
        }}
      >
        mm
      </div>

      {/* Horizontal top ruler */}
      <svg
        width={widthPx}
        height={RULER_THICKNESS}
        className="absolute select-none pointer-events-none overflow-hidden"
        style={{ top: -RULER_THICKNESS, left: 0 }}
      >
        <rect x={0} y={0} width={widthPx} height={RULER_THICKNESS} fill="#16181c" />
        {activeRect && activeX1 > activeX0 && (
          <rect
            x={activeX0}
            y={0}
            width={Math.max(2, activeX1 - activeX0)}
            height={RULER_THICKNESS}
            fill="rgba(232,93,42,0.22)"
          />
        )}
        <line x1={0} y1={RULER_THICKNESS - 0.5} x2={widthPx} y2={RULER_THICKNESS - 0.5} stroke="#292c34" />
        {hTicks.map((m) => {
          const x = m * pxPerMm;
          if (x > widthPx + 0.5) return null;
          const isMajor = m % (majorStep * 2) === 0;
          const isMid = m % majorStep === 0;
          const tickH = isMajor ? 10 : isMid ? 7 : 3.5;
          return (
            <g key={m}>
              <line
                x1={x}
                y1={RULER_THICKNESS}
                x2={x}
                y2={RULER_THICKNESS - tickH}
                stroke={isMajor ? '#8a92a2' : '#434854'}
                strokeWidth="1"
              />
              {isMajor && m < widthMm - 1 && (
                <text
                  x={x + 2.5}
                  y={10}
                  fill="#9aa2b1"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {m}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Vertical left ruler */}
      <svg
        width={RULER_THICKNESS}
        height={heightPx}
        className="absolute select-none pointer-events-none overflow-hidden"
        style={{ top: 0, left: -RULER_THICKNESS }}
      >
        <rect x={0} y={0} width={RULER_THICKNESS} height={heightPx} fill="#16181c" />
        {activeRect && activeY1 > activeY0 && (
          <rect
            x={0}
            y={activeY0}
            width={RULER_THICKNESS}
            height={Math.max(2, activeY1 - activeY0)}
            fill="rgba(232,93,42,0.22)"
          />
        )}
        <line x1={RULER_THICKNESS - 0.5} y1={0} x2={RULER_THICKNESS - 0.5} y2={heightPx} stroke="#292c34" />
        {vTicks.map((m) => {
          const y = m * pxPerMm;
          if (y > heightPx + 0.5) return null;
          const isMajor = m % (majorStep * 2) === 0;
          const isMid = m % majorStep === 0;
          const tickW = isMajor ? 10 : isMid ? 7 : 3.5;
          return (
            <g key={m}>
              <line
                x1={RULER_THICKNESS}
                y1={y}
                x2={RULER_THICKNESS - tickW}
                y2={y}
                stroke={isMajor ? '#8a92a2' : '#434854'}
                strokeWidth="1"
              />
              {isMajor && m < heightMm - 1 && (
                <text
                  x={2}
                  y={y + 9}
                  fill="#9aa2b1"
                  fontSize="8.5"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {m}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
};
