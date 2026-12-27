// The words in a photo of a QR code, or null. The phone's own reader goes first where the browser has one (Chrome on
// Android). Otherwise the whole photo is read at a few sizes, then its parts up close, for a code that came out small.
type Detector = { detect(image: ImageBitmap): Promise<{ rawValue: string }[]> };

export async function readQr(photo: Blob): Promise<string | null> {
  const image = await createImageBitmap(photo);
  const Native = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (Native) {
    const found = await new Native({ formats: ['qr_code'] }).detect(image).catch(() => []);
    if (found[0]?.rawValue) return found[0].rawValue;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  const read = (x: number, y: number, w: number, h: number, side: number) => {
    const k = Math.min(1, side / Math.max(w, h));
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    g.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
    return jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data || null;
  };
  const { width: W, height: H } = image;
  for (const side of [1000, 600, 1600]) {
    const text = read(0, 0, W, H, side);
    if (text) return text;
  }
  for (const part of [0.6, 0.4]) {
    const w = Math.min(W, H) * part;
    for (const fy of [0.5, 0.25, 0.75]) for (const fx of [0.5, 0.2, 0.8]) {
      const x = Math.max(0, Math.min(W - w, W * fx - w / 2)), y = Math.max(0, Math.min(H - w, H * fy - w / 2));
      const text = read(x, y, w, w, 900) ?? read(x, y, w, w, 500);
      if (text) return text;
    }
  }
  return null;
}
