import { AppState, ASPECT_RATIOS } from '../types';

/**
 * Layout math shared by the live preview (CSS) and the PNG export (canvas).
 * Everything is expressed in a "design space" whose longest side is BASE_SIZE,
 * so the preview is simply this space scaled to fit, and the export is this
 * space multiplied by an output scale factor. Keeping one source of truth is
 * what makes the preview match the exported image.
 */
export const BASE_SIZE = 2400;

export interface CanvasSize {
  width: number;
  height: number;
}

export interface FrameLayout {
  minDim: number;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  shadowBlur: number;
  shadowOffsetY: number;
  stackOffset: number;
  glassBorder: number;
  noiseScale: number;
}

export const getCanvasSize = (state: Pick<AppState, 'aspectRatio' | 'imageWidth' | 'imageHeight'>): CanvasSize => {
  let ratio = ASPECT_RATIOS[state.aspectRatio];
  if (state.aspectRatio === 'auto') {
    ratio = state.imageWidth > 0 && state.imageHeight > 0 ? state.imageWidth / state.imageHeight : 4 / 3;
  }
  return ratio >= 1
    ? { width: BASE_SIZE, height: BASE_SIZE / ratio }
    : { width: BASE_SIZE * ratio, height: BASE_SIZE };
};

export const computeFrameLayout = (state: AppState, canvas: CanvasSize): FrameLayout => {
  const { width, height } = canvas;
  const minDim = Math.min(width, height);

  // Padding: 0–100 maps to 0–40% of the shorter side, applied on every edge.
  const padding = (state.padding / 100) * (minDim * 0.4);
  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);

  const imgRatio = state.imageWidth > 0 && state.imageHeight > 0 ? state.imageWidth / state.imageHeight : 4 / 3;
  let drawW: number;
  let drawH: number;
  if (imgRatio > availW / availH) {
    drawW = availW;
    drawH = availW / imgRatio;
  } else {
    drawH = availH;
    drawW = availH * imgRatio;
  }

  const radius = Math.min((state.borderRadius / 100) * (minDim * 0.08), drawW / 2, drawH / 2);

  return {
    minDim,
    x: (width - drawW) / 2,
    y: (height - drawH) / 2,
    width: drawW,
    height: drawH,
    radius,
    shadowBlur: (state.shadow / 100) * (minDim * 0.15),
    shadowOffsetY: (state.shadow / 100) * (minDim * 0.06),
    stackOffset: minDim * 0.02,
    glassBorder: Math.max(1, minDim * 0.002),
    noiseScale: 0.8 + state.noiseRoughness * 1.2,
  };
};

/** Linear-gradient endpoints that reproduce CSS `linear-gradient(<angle>deg, ...)` on a canvas. */
export const getGradientLine = (angleDeg: number, width: number, height: number) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const length = Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad));
  const dx = (Math.cos(rad) * length) / 2;
  const dy = (Math.sin(rad) * length) / 2;
  const cx = width / 2;
  const cy = height / 2;
  return { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
};

// Stack-style "cards" behind the screenshot, shared by preview and export.
export const STACK_LAYERS = [
  { step: 2, color: 'rgba(255,255,255,0.16)' },
  { step: 1, color: 'rgba(255,255,255,0.49)' },
] as const;

export const GLASS_SHINE_STOPS: [number, string][] = [
  [0, 'rgba(255,255,255,0.4)'],
  [0.5, 'rgba(255,255,255,0)'],
  [1, 'rgba(255,255,255,0.1)'],
];

export const SHADOW_COLOR = 'rgba(0, 0, 0, 0.4)';

/* ---------- Noise ---------- */

export const NOISE_TILE_SIZE = 512;
let noiseTile: HTMLCanvasElement | null = null;
let noiseTileUrl: string | null = null;

/** A single grayscale noise tile, generated once and reused by preview and export. */
export const getNoiseTile = (): HTMLCanvasElement => {
  if (noiseTile) return noiseTile;
  const canvas = document.createElement('canvas');
  canvas.width = NOISE_TILE_SIZE;
  canvas.height = NOISE_TILE_SIZE;
  const ctx = canvas.getContext('2d')!;
  const data = ctx.createImageData(NOISE_TILE_SIZE, NOISE_TILE_SIZE);
  const buf = new Uint32Array(data.data.buffer);
  for (let i = 0; i < buf.length; i++) {
    const v = (Math.random() * 256) | 0;
    buf[i] = (255 << 24) | (v << 16) | (v << 8) | v;
  }
  ctx.putImageData(data, 0, 0);
  noiseTile = canvas;
  return canvas;
};

export const getNoiseTileUrl = (): string => {
  if (!noiseTileUrl) noiseTileUrl = getNoiseTile().toDataURL('image/png');
  return noiseTileUrl;
};
