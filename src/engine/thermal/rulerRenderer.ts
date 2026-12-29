import { DOTS_PER_MM, type RulerElement, type RulerUnit } from '../../types/studio';

const MM_PER_CM = 10;
const MM_PER_INCH = 25.4;
const MM_PER_PT = 25.4 / 72;

const UNIT_SHORT_LABEL: Record<RulerUnit, string> = {
  cm: 'cm',
  inch: 'in',
  pt: 'pt',
  px: 'px',
};

interface TickSpec {
  unitMm: number;
  majorEvery: number;
  mediumEvery: number;
  minorEvery: number;
  microEvery?: number;
  formatLabel: (value: number) => string;
}

function getTickSpec(unit: RulerUnit, dpi: number, effScale: number): TickSpec {
  const safeDpi = Math.max(30, Math.min(1200, Number(dpi) || 203));

  if (unit === 'cm') {
    const pxPerMm = effScale;
    // Choose a readable major step in mm
    let majorMm = 10;
    if (pxPerMm * 10 < 22) majorMm = 20;
    if (pxPerMm * 20 < 22) majorMm = 50;
    return {
      unitMm: 1,
      majorEvery: majorMm,
      mediumEvery: majorMm === 10 ? 5 : majorMm / 2,
      minorEvery: majorMm <= 20 ? 1 : 5,
      formatLabel: (vMm) => {
        const cm = vMm / MM_PER_CM;
        return Number.isInteger(cm) ? String(cm) : cm.toFixed(1);
      },
    };
  }

  if (unit === 'inch') {
    const pxPerIn = MM_PER_INCH * effScale;
    // Base unit = 1/16 inch
    const showSixteenth = pxPerIn / 16 >= 3.2;
    const showEighth = pxPerIn / 8 >= 2.8;
    const showQuarter = pxPerIn / 4 >= 2.8;
    return {
      unitMm: MM_PER_INCH / 16,
      majorEvery: 16,
      mediumEvery: 8,
      minorEvery: showQuarter ? 4 : 8,
      microEvery: showSixteenth ? 1 : showEighth ? 2 : undefined,
      formatLabel: (sixteenths) => {
        const inches = sixteenths / 16;
        return Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
      },
    };
  }

  if (unit === 'pt') {
    const pxPerPt = MM_PER_PT * effScale;
    const candidates = [18, 36, 72, 144, 288];
    const major = candidates.find((c) => c * pxPerPt >= 28) ?? 288;
    const medium = major / 2;
    const minor = major >= 72 ? 12 : 6;
    return {
      unitMm: MM_PER_PT,
      majorEvery: major,
      mediumEvery: medium,
      minorEvery: minor,
      microEvery: major <= 36 && pxPerPt * 3 >= 3 ? 3 : undefined,
      formatLabel: (vPt) => String(Math.round(vPt)),
    };
  }

  // unit === 'px' at custom/head DPI
  const mmPerPx = MM_PER_INCH / safeDpi;
  const screenPxPerRulerPx = mmPerPx * effScale;
  const candidates = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  const major = candidates.find((c) => c * screenPxPerRulerPx >= 34) ?? 2000;
  const medium = major / 2;
  const minor = major >= 100 ? major / 10 : Math.max(1, major / 5);
  return {
    unitMm: mmPerPx,
    majorEvery: major,
    mediumEvery: medium,
    minorEvery: minor,
    formatLabel: (vPx) => String(Math.round(vPx)),
  };
}

function drawTickBand(
  ctx: CanvasRenderingContext2D,
  opts: {
    unit: RulerUnit;
    dpi: number;
    wPx: number;
    bandY: number;
    bandH: number;
    fromTop: boolean;
    effScale: number;
    strokePx: number;
    startOffsetMm: number;
    showNumbers: boolean;
    showUnitLabels: boolean;
    showBaseline: boolean;
    fg: string;
    bg: string;
    reserveRightPx: number;
  }
) {
  const {
    unit,
    dpi,
    wPx,
    bandY,
    bandH,
    fromTop,
    effScale,
    strokePx,
    startOffsetMm,
    showNumbers,
    showUnitLabels,
    showBaseline,
    fg,
    bg,
    reserveRightPx,
  } = opts;

  const spec = getTickSpec(unit, dpi, effScale);
  const wMm = wPx / effScale;
  const startUnit = Math.floor(startOffsetMm / spec.unitMm) - 1;
  const endUnit = Math.ceil((startOffsetMm + wMm) / spec.unitMm) + 1;

  const minorW = Math.max(1, Math.round(strokePx * 0.65));
  const mediumW = Math.max(1, Math.round(strokePx * 0.85));
  const majorW = Math.max(1, Math.round(strokePx));
  const baseW = Math.max(1, Math.round(strokePx));

  const majorLen = Math.max(3, bandH * (showNumbers ? 0.5 : 0.78));
  const mediumLen = Math.max(2, bandH * (showNumbers ? 0.34 : 0.52));
  const minorLen = Math.max(1.5, bandH * (showNumbers ? 0.22 : 0.34));
  const microLen = Math.max(1, bandH * (showNumbers ? 0.14 : 0.22));

  const fontSizePx = Math.max(6, Math.min(bandH * 0.44, 2.7 * effScale));
  ctx.font = `700 ${fontSizePx.toFixed(1)}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
  ctx.textBaseline = fromTop ? 'bottom' : 'top';
  ctx.fillStyle = fg;

  // Baseline rule along edge
  if (showBaseline) {
    const by = fromTop ? Math.round(bandY) : Math.round(bandY + bandH - baseW);
    ctx.fillRect(0, by, wPx, baseW);
  }

  // Reserve a small zone on the right for the unit tag so numbers don't collide
  const unitTag = UNIT_SHORT_LABEL[unit];
  const unitTagW = showUnitLabels ? ctx.measureText(unitTag).width + Math.max(4, effScale * 1.1) : 0;
  const labelMaxX = wPx - Math.max(reserveRightPx, unitTagW + 2);

  // Track last drawn label edge to guarantee zero overlap at any width/DPI
  let lastLabelRight = -1000;
  const minLabelGap = Math.max(3, fontSizePx * 0.45);

  const stepBase = spec.microEvery ?? spec.minorEvery;
  const safeStart = Math.ceil(startUnit / stepBase) * stepBase;
  // Cap iterations defensively if someone sets extreme DPI/width
  const maxIter = 5000;
  let iter = 0;

  for (let u = safeStart; u <= endUnit && iter < maxIter; u += stepBase, iter++) {
    const posMm = u * spec.unitMm - startOffsetMm;
    const xPx = posMm * effScale;
    if (xPx < -1 || xPx > wPx + 1) continue;

    const absMod = (n: number, d: number) => Math.abs(Math.round(n) % Math.round(d));
    const isMajor = absMod(u, spec.majorEvery) === 0;
    const isMedium = !isMajor && absMod(u, spec.mediumEvery) === 0;
    const isMinor = !isMajor && !isMedium && absMod(u, spec.minorEvery) === 0;

    let tickLen = microLen;
    let tickW = minorW;
    if (isMajor) {
      tickLen = majorLen;
      tickW = majorW;
    } else if (isMedium) {
      tickLen = mediumLen;
      tickW = mediumW;
    } else if (isMinor) {
      tickLen = minorLen;
      tickW = minorW;
    }

    const tx = Math.round(xPx - tickW / 2);
    const ty = fromTop ? Math.round(bandY) : Math.round(bandY + bandH - tickLen);
    ctx.fillRect(tx, ty, tickW, Math.max(1, Math.round(tickLen)));

    if (showNumbers && isMajor) {
      const label = spec.formatLabel(u);
      const tw = ctx.measureText(label).width;
      // Left-align label 0 inside edge; center all other labels on their tick
      let lx = xPx - tw / 2;
      if (xPx < tw * 0.65) lx = Math.max(1, xPx + majorW * 0.8 + 1);
      if (lx > lastLabelRight + minLabelGap && lx + tw <= labelMaxX) {
        const ly = fromTop
          ? bandY + bandH - Math.max(1, bandH * 0.04)
          : bandY + Math.max(1, bandH * 0.06);
        ctx.textAlign = 'left';
        ctx.fillText(label, Math.round(lx), Math.round(ly));
        lastLabelRight = lx + tw;
      }
    }
  }

  // Right-aligned unit tag with crisp backing pill so it stays legible over ticks
  if (showUnitLabels) {
    const padX = Math.max(2, effScale * 0.35);
    const tagW = Math.ceil(ctx.measureText(unitTag).width + padX * 2);
    const tagH = Math.ceil(fontSizePx + 2);
    const tx = Math.max(1, Math.round(wPx - tagW - 1));
    const ty = fromTop
      ? Math.round(bandY + bandH - tagH - Math.max(1, bandH * 0.03))
      : Math.round(bandY + Math.max(1, bandH * 0.03));
    ctx.fillStyle = bg;
    ctx.fillRect(tx, ty, tagW, tagH);
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(unitTag, Math.round(tx + padX), Math.round(ty + tagH / 2 + 0.5));
  }
}

export function computeRecommendedRulerHeightMm(unitCount: number, showDpiLegend: boolean): number {
  const count = Math.max(1, unitCount);
  const perBand = count === 1 ? 8.5 : count === 2 ? 7 : 6.2;
  const legendExtra = showDpiLegend ? 3.5 : 0;
  return Math.round((count * perBand + legendExtra) * 10) / 10;
}

export function drawRuler(
  ctx: CanvasRenderingContext2D,
  el: RulerElement,
  effScale: number
) {
  const wPx = Math.max(4, Math.round((el.w || 40) * effScale));
  const hPx = Math.max(8, Math.round((el.h || 14) * effScale));
  const strokePx = Math.max(1, Math.round((el.strokeWidthMm || 0.25) * effScale));
  const inverted = Boolean(el.invert);
  const fg = inverted ? '#ffffff' : '#000000';
  const bg = inverted ? '#000000' : '#ffffff';

  const units: RulerUnit[] =
    Array.isArray(el.units) && el.units.length > 0 ? el.units : ['cm', 'inch'];
  const dpi = Math.max(30, Math.min(1200, Math.round(el.dpi || Math.round(DOTS_PER_MM * 25.4))));
  const showDpiLegend = el.showDpiLegend !== false;
  const showUnitLabels = el.showUnitLabels !== false;
  const showNumbers = el.showNumbers !== false;
  const showBaseline = el.showBaseline !== false;
  const startOffsetMm = Number.isFinite(el.startOffsetMm) ? el.startOffsetMm : 0;
  const tickSide = el.tickSide || 'both';

  // Background fill (always opaque white or black so thermal threshold stays razor sharp)
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, wPx, hPx);

  // Outer crisp hairline box sides if baseline enabled
  if (showBaseline) {
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, strokePx, hPx);
    ctx.fillRect(wPx - strokePx, 0, strokePx, hPx);
  }

  // Reserve a centered/top or bottom band for the DPI legend when enabled
  const legendH = showDpiLegend ? Math.max(8, Math.min(hPx * 0.3, 3.4 * effScale)) : 0;
  const bodyY = tickSide === 'bottom' && legendH > 0 ? legendH : 0;
  const bodyH = Math.max(6, hPx - legendH);

  if (units.length === 2 && tickSide === 'both') {
    const bandH = bodyH / 2;
    drawTickBand(ctx, {
      unit: units[0],
      dpi,
      wPx,
      bandY: bodyY,
      bandH,
      fromTop: true,
      effScale,
      strokePx,
      startOffsetMm,
      showNumbers,
      showUnitLabels,
      showBaseline,
      fg,
      bg,
      reserveRightPx: 0,
    });
    drawTickBand(ctx, {
      unit: units[1],
      dpi,
      wPx,
      bandY: bodyY + bandH,
      bandH,
      fromTop: false,
      effScale,
      strokePx,
      startOffsetMm,
      showNumbers,
      showUnitLabels,
      showBaseline,
      fg,
      bg,
      reserveRightPx: 0,
    });
  } else {
    const bandH = bodyH / units.length;
    units.forEach((unit, idx) => {
      const bandY = bodyY + idx * bandH;
      const fromTop =
        tickSide === 'top' ? true : tickSide === 'bottom' ? false : idx === 0;
      drawTickBand(ctx, {
        unit,
        dpi,
        wPx,
        bandY,
        bandH,
        fromTop,
        effScale,
        strokePx,
        startOffsetMm,
        showNumbers,
        showUnitLabels,
        showBaseline: showBaseline || idx > 0,
        fg,
        bg,
        reserveRightPx: 0,
      });
    });
  }

  // DPI Legend strip
  if (showDpiLegend && legendH >= 7) {
    const ly = tickSide === 'bottom' ? 0 : bodyH;
    if (showBaseline) {
      ctx.fillStyle = fg;
      const divY = tickSide === 'bottom' ? Math.round(ly + legendH - strokePx) : Math.round(ly);
      ctx.fillRect(0, divY, wPx, Math.max(1, Math.round(strokePx * 0.7)));
    }
    const fontPx = Math.max(5.5, Math.min(legendH * 0.64, 2.2 * effScale));
    ctx.font = `600 ${fontPx.toFixed(1)}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    const midY = Math.round(ly + legendH / 2 + 0.5);
    const padX = Math.max(3, effScale * 0.7);
    const dpmm = (dpi / MM_PER_INCH).toFixed(1);
    const fullLegend = `${dpi} DPI · ${dpmm} px/mm · ${units.map((u) => UNIT_SHORT_LABEL[u]).join(' / ')}`;
    const mediumLegend = `${dpi} DPI · ${dpmm} px/mm`;
    const shortLegend = `${dpi} DPI`;
    const maxW = Math.max(8, wPx - padX * 2);
    const text =
      ctx.measureText(fullLegend).width <= maxW
        ? fullLegend
        : ctx.measureText(mediumLegend).width <= maxW
          ? mediumLegend
          : shortLegend;
    ctx.textAlign = 'left';
    ctx.fillText(text, Math.round(padX), midY);

    // Show span readout on right side if it fits cleanly
    const spanText = `${Math.round(el.w * 10) / 10} mm`;
    const leftW = ctx.measureText(text).width;
    const rightW = ctx.measureText(spanText).width;
    if (leftW + rightW + padX * 3 <= wPx) {
      ctx.textAlign = 'right';
      ctx.fillText(spanText, Math.round(wPx - padX), midY);
    }
  }

  ctx.restore();
}
