import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import type { BarcodeElement } from '../../types/studio';
import { applyInvertToCanvas } from './dithering';

export async function renderBarcodeCanvas(el: BarcodeElement, wPx: number, hPx: number): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = Math.max(10, Math.round(wPx));
  c.height = Math.max(10, Math.round(hPx));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  const data = (el.data || '').trim() || '6181';

  if (el.format === 'qr') {
    const size = Math.max(16, Math.min(c.width, c.height));
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, data, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
    const ox = Math.round((c.width - size) / 2);
    const oy = Math.round((c.height - size) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, ox, oy, size, size);
    if (el.invert) applyInvertToCanvas(c);
    return c;
  }

  const tmp = document.createElement('canvas');
  const formatMap: Record<string, string> = {
    code128: 'CODE128',
    code39: 'CODE39',
    ean13: 'EAN13',
    ean8: 'EAN8',
    upca: 'UPC',
    itf: 'ITF',
  };
  try {
    JsBarcode(tmp, data, {
      format: formatMap[el.format] || 'CODE128',
      displayValue: el.showText !== false,
      background: '#ffffff',
      lineColor: '#000000',
      margin: 6,
      width: Math.max(2, Math.round(c.width / 100)),
      height: Math.max(20, Math.round(c.height * (el.showText !== false ? 0.72 : 0.9))),
      fontSize: Math.max(14, Math.round(c.height * 0.16)),
      font: 'IBM Plex Mono',
    });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, c.width, c.height);
  } catch {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(c.width * 0.01));
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    ctx.fillStyle = '#000000';
    ctx.font = `600 ${Math.max(12, Math.round(c.height * 0.14))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Invalid ${el.format.toUpperCase()}`, c.width / 2, c.height / 2);
  }
  if (el.invert) applyInvertToCanvas(c);
  return c;
}
