// Canvas helpers that work both on the main thread and inside a Web Worker.

export type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const createCanvas = (width: number, height: number): AnyCanvas => {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

export const getContext = (canvas: AnyCanvas, opts?: CanvasRenderingContext2DSettings): Ctx2D => {
  const ctx = canvas.getContext('2d', opts) as Ctx2D | null;
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  return ctx;
};

export const canvasToBlob = (canvas: AnyCanvas, type = 'image/png', quality?: number): Promise<Blob> => {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode image'))), type, quality)
  );
};

/* ---------- Noise ---------- */

export const NOISE_TILE_SIZE = 512;
let noiseTile: AnyCanvas | null = null;

// Seeded PRNG so the preview (main thread) and the export (worker) use identical noise.
const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const getNoiseTile = (): AnyCanvas => {
  if (noiseTile) return noiseTile;
  const canvas = createCanvas(NOISE_TILE_SIZE, NOISE_TILE_SIZE);
  const ctx = getContext(canvas);
  const data = ctx.createImageData(NOISE_TILE_SIZE, NOISE_TILE_SIZE);
  const buf = new Uint32Array(data.data.buffer);
  const rand = mulberry32(1337);
  for (let i = 0; i < buf.length; i++) {
    const v = (rand() * 256) | 0;
    buf[i] = (255 << 24) | (v << 16) | (v << 8) | v;
  }
  ctx.putImageData(data, 0, 0);
  noiseTile = canvas;
  return canvas;
};

/** Path for a rectangle with independent corner radii [tl, tr, br, bl]. */
export const roundedRectPath = (
  ctx: Ctx2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) => {
  const max = Math.max(0, Math.min(w, h) / 2);
  const [tl, tr, br, bl] = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.max(0, Math.min(v, max)));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
};
