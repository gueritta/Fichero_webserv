export function makeThumbnailDataUrl(sourceCanvas: HTMLCanvasElement, maxSize = 72): string {
  const scale = Math.min(1, maxSize / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  return c.toDataURL('image/png');
}

export function encodeGsV0(canvas: HTMLCanvasElement): { bytes: Uint8Array; widthBytes: number; heightDots: number } {
  const w = canvas.width;
  const h = canvas.height;
  const widthBytes = Math.ceil(w / 8);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h).data;

  const header = new Uint8Array([
    0x1d,
    0x76,
    0x30,
    0x00,
    widthBytes & 0xff,
    (widthBytes >> 8) & 0xff,
    h & 0xff,
    (h >> 8) & 0xff,
  ]);
  const payload = new Uint8Array(widthBytes * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const lum = img[(y * w + x) * 4];
      if (lum < 128) {
        const byteIdx = y * widthBytes + (x >> 3);
        payload[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  const bytes = new Uint8Array(header.length + payload.length);
  bytes.set(header, 0);
  bytes.set(payload, header.length);
  return { bytes, widthBytes, heightDots: h };
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode canvas PNG'));
    }, 'image/png');
  });
}
