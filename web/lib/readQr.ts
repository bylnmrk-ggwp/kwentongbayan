// The words in a photo of a QR code, or null. The photo is read at a few sizes: a phone's own is far larger than needed,
// and a code that fills the frame reads best small.
export async function readQr(photo: Blob): Promise<string | null> {
  const [{ default: jsQR }, image] = await Promise.all([import('jsqr'), createImageBitmap(photo)]);
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  for (const side of [1000, 600, 1600]) {
    const k = Math.min(1, side / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    const found = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    if (found?.data) return found.data;
  }
  return null;
}
