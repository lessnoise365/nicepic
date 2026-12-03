// Image pipeline. Runs inside the Web Worker, or on the main thread as a fallback.
import { Annotation, CropRect, ExportSettings, Gradient, ImageCrop, Style } from '../types';
import { canvasToBlob, createCanvas, getContext } from './canvas';
import { suggestGradients } from './palette';
import { layoutFor, render } from './render';

export const PREVIEW_MAX = 2048;
const MAX_EXPORT_SCALE = 3;
const MAX_EXPORT_PIXELS = 40_000_000;
const OPAQUE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/bmp']);

export interface PreparedImage {
  crop: CropRect;
  width: number;
  height: number;
  preview: ImageBitmap;
  palette: Gradient[];
}

export interface ExportRequest {
  style: Style;
  blob: Blob;
  crop: CropRect; // trimmed area of the decoded blob, in pixels
  userCrop: ImageCrop; // user crop within that area
  palette: Gradient[];
  annotations: Annotation[];
  settings: ExportSettings;
}

const toBitmap = async (canvas: ReturnType<typeof createCanvas>): Promise<ImageBitmap> =>
  'transferToImageBitmap' in canvas ? canvas.transferToImageBitmap() : createImageBitmap(canvas);

/** Decode, trim transparent borders, build a preview bitmap and background suggestions. */
export const prepareImage = async (blob: Blob): Promise<PreparedImage> => {
  const bitmap = await createImageBitmap(blob);
  try {
    let crop: CropRect = { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    if (!OPAQUE_TYPES.has(blob.type)) crop = findOpaqueBounds(bitmap) ?? crop;

    const s = Math.min(1, PREVIEW_MAX / Math.max(crop.width, crop.height));
    const pc = createCanvas(crop.width * s, crop.height * s);
    const pctx = getContext(pc);
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, pc.width, pc.height);

    const sample = createCanvas(64, 64);
    const sctx = getContext(sample, { willReadFrequently: true });
    sctx.drawImage(pc as CanvasImageSource, 0, 0, 64, 64);
    const palette = suggestGradients(sctx.getImageData(0, 0, 64, 64).data);

    return { crop, width: crop.width, height: crop.height, preview: await toBitmap(pc), palette };
  } finally {
    bitmap.close();
  }
};

/** Bounding box of non-transparent pixels, or null when no trimming is needed. */
const findOpaqueBounds = (bitmap: ImageBitmap): CropRect | null => {
  const { width, height } = bitmap;
  const canvas = createCanvas(width, height);
  const ctx = getContext(canvas, { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] !== 0;

  // If all four corners are opaque, every edge has content: nothing to trim.
  if (opaque(0, 0) && opaque(width - 1, 0) && opaque(0, height - 1) && opaque(width - 1, height - 1)) return null;

  const rowHas = (y: number) => { for (let x = 0; x < width; x++) if (opaque(x, y)) return true; return false; };
  const colHas = (x: number, t: number, b: number) => { for (let y = t; y < b; y++) if (opaque(x, y)) return true; return false; };

  let top = 0;
  while (top < height && !rowHas(top)) top++;
  if (top === height) return null;
  let bottom = height;
  while (bottom > top && !rowHas(bottom - 1)) bottom--;
  let left = 0;
  while (left < width && !colHas(left, top, bottom)) left++;
  let right = width;
  while (right > left && !colHas(right - 1, top, bottom)) right--;

  if (right - left === width && bottom - top === height) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/** Render the final image at full resolution. */
export const exportImage = async (req: ExportRequest): Promise<Blob> => {
  const { crop } = req;
  const bitmap = await createImageBitmap(req.blob, crop.x, crop.y, crop.width, crop.height);
  try {
    const input = {
      style: req.style,
      image: { source: bitmap, width: crop.width, height: crop.height, crop: req.userCrop, palette: req.palette },
      annotations: req.annotations,
    };
    const L = layoutFor(input);

    let scale: number;
    if (req.settings.width === 'auto') {
      // Draw the screenshot at ~1:1 with its source pixels.
      scale = Math.min(Math.max(1, (crop.width * req.userCrop.w) / L.image.width), MAX_EXPORT_SCALE);
    } else {
      scale = req.settings.width / L.width;
    }
    scale = Math.min(scale, Math.sqrt(MAX_EXPORT_PIXELS / (L.width * L.height)));

    const canvas = createCanvas(L.width * scale, L.height * scale);
    const ctx = getContext(canvas);
    // Use the exact pixel size so rounding doesn't leave a hairline at the edge.
    render(ctx, input, { scale: canvas.width / L.width });

    const type = req.settings.format === 'jpeg' ? 'image/jpeg' : 'image/png';
    return await canvasToBlob(canvas, type, req.settings.format === 'jpeg' ? 0.92 : undefined);
  } finally {
    bitmap.close();
  }
};
