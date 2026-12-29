export function formatLogTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatFeedMm(mm: number): string {
  if (mm >= 10) {
    const cm = mm / 10;
    return Number.isInteger(cm) ? `${cm}cm` : `${cm.toFixed(1)}cm`;
  }
  return `${Math.round(mm)}mm`;
}

export function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function formatClockTime(ts: number | null): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function buildSparklinePath(
  history: ReadonlyArray<{ pct: number }>,
  width: number,
  height: number,
  verticalPad = 6
): string | null {
  if (history.length <= 1) return null;
  const usableH = Math.max(4, height - verticalPad);
  const bottomY = height - Math.max(1, Math.floor(verticalPad / 2));
  return history
    .map((p, i) => {
      const x = (i / (history.length - 1)) * width;
      const clamped = Math.max(0, Math.min(100, p.pct));
      const y = bottomY - (clamped / 100) * usableH;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
