export const COPIES_RANGE = { min: 1, max: 200 } as const;
export const DENSITY_RANGE = { min: 1, max: 10 } as const;
export const SPEED_RANGE = { min: 1, max: 5 } as const;

/** Maps the Studio density slider (0..10) onto the printer burn register (0..5). */
export function mapHardwareDensity(density: number): number {
  return Math.max(0, Math.min(5, Math.round((density * 5) / 10)));
}

export function buildSplitPdfFilename(splitCount: number, pageWidthMm: number): string {
  return `fichero_split_${splitCount}x_${Math.round(pageWidthMm)}mm.pdf`;
}

export function buildSinglePdfFilename(widthMm: number, heightMm: number): string {
  return `fichero_${widthMm}x${heightMm}mm.pdf`;
}

export function buildBatchPdfFilename(copies: number): string {
  return `fichero_batch_${copies}copies.pdf`;
}

export function buildSplitZipFilename(stripCount: number): string {
  return `fichero_split_${stripCount}strips.zip`;
}

export function buildSplitGsV0ZipFilename(stripCount: number): string {
  return `fichero_gsv0_split_${stripCount}strips.zip`;
}

export function buildBatchZipFilename(copies: number): string {
  return `fichero_batch_${copies}copies.zip`;
}

export function buildSinglePngFilename(
  labelW: number,
  labelH: number,
  widthDots: number,
  heightDots: number
): string {
  return `fichero_${labelW}x${labelH}mm_${widthDots}x${heightDots}.png`;
}

export function buildSingleGsV0Filename(widthDots: number, heightDots: number, density: number): string {
  return `fichero_${widthDots}x${heightDots}_d${density}.bin`;
}
