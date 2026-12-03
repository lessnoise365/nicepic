export const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });

export interface PreparedImage {
  /** Object URL; the caller owns it and must revoke it when done. */
  src: string;
  width: number;
  height: number;
}

// Formats that can't carry transparency don't need a trim pass.
const OPAQUE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/bmp']);

/**
 * Loads an uploaded file and trims fully transparent borders
 * (e.g. the empty margin around macOS window screenshots).
 */
export const prepareImage = async (file: Blob): Promise<PreparedImage> => {
  const originalUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await loadImage(originalUrl);
  } catch (err) {
    URL.revokeObjectURL(originalUrl);
    throw err;
  }

  const original = { src: originalUrl, width: img.naturalWidth, height: img.naturalHeight };
  if (OPAQUE_TYPES.has(file.type)) return original;

  try {
    const trimmed = await trimTransparentPixels(img);
    if (!trimmed) return original;
    URL.revokeObjectURL(originalUrl);
    return trimmed;
  } catch (err) {
    console.error('Failed to trim image transparency', err);
    return original;
  }
};

/** Returns a trimmed copy, or null when nothing needs trimming. */
const trimTransparentPixels = async (img: HTMLImageElement): Promise<PreparedImage | null> => {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] !== 0;

  // Fast path: all four corners opaque means there is no transparent border.
  if (opaque(0, 0) && opaque(width - 1, 0) && opaque(0, height - 1) && opaque(width - 1, height - 1)) {
    return null;
  }

  const rowHasContent = (y: number) => {
    for (let x = 0; x < width; x++) if (opaque(x, y)) return true;
    return false;
  };
  const colHasContent = (x: number, top: number, bottom: number) => {
    for (let y = top; y < bottom; y++) if (opaque(x, y)) return true;
    return false;
  };

  let top = 0;
  while (top < height && !rowHasContent(top)) top++;
  if (top === height) return null; // fully transparent

  let bottom = height;
  while (bottom > top && !rowHasContent(bottom - 1)) bottom--;
  let left = 0;
  while (left < width && !colHasContent(left, top, bottom)) left++;
  let right = width;
  while (right > left && !colHasContent(right - 1, top, bottom)) right--;

  const trimW = right - left;
  const trimH = bottom - top;
  if (trimW === width && trimH === height) return null;

  const out = document.createElement('canvas');
  out.width = trimW;
  out.height = trimH;
  out.getContext('2d')!.drawImage(canvas, left, top, trimW, trimH, 0, 0, trimW, trimH);

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return { src: URL.createObjectURL(blob), width: trimW, height: trimH };
};
