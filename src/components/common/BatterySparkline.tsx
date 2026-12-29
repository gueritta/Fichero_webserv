import React from 'react';
import { buildSparklinePath } from '../top-panel/formatters';

export interface BatterySparklineProps {
  history: ReadonlyArray<{ pct: number }>;
  strokeColor?: string;
  width?: number;
  height?: number;
  verticalPad?: number;
  strokeWidth?: number;
  className?: string;
}

export const BatterySparkline: React.FC<BatterySparklineProps> = ({
  history,
  strokeColor = '#e85d2a',
  width = 220,
  height = 48,
  verticalPad = 10,
  strokeWidth = 1.8,
  className = 'w-full h-full px-2',
}) => {
  const path = buildSparklinePath(history, width, height, verticalPad);
  if (!path) return null;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className}>
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  );
};
