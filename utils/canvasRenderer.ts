import { AppState } from '../types';
import {
  computeFrameLayout,
  getCanvasSize,
  getGradientLine,
  getNoiseTile,
  GLASS_SHINE_STOPS,
  SHADOW_COLOR,
  STACK_LAYERS,
} from './layout';
import { loadImage } from './imageUtils';

// Upper bounds for the exported file: keep the screenshot at (up to) its native
// resolution, but never exceed ~40 MP or 3x the design space.
const MAX_EXPORT_SCALE = 3;
const MAX_EXPORT_PIXELS = 40_000_000;

export const renderToBlob = async (state: AppState): Promise<Blob> => {
  if (!state.imageSrc) throw new Error('No image to render');

  const img = await loadImage(state.imageSrc);
  // Prefer the real decoded size in case state is stale.
  const renderState: AppState = { ...state, imageWidth: img.naturalWidth, imageHeight: img.naturalHeight };

  const size = getCanvasSize(renderState);
  const frame = computeFrameLayout(renderState, size);

  // Scale output so the screenshot is drawn at ~1:1 with its source pixels.
  const wanted = Math.max(1, img.naturalWidth / frame.width);
  const pixelCap = Math.sqrt(MAX_EXPORT_PIXELS / (size.width * size.height));
  const scale = Math.min(wanted, pixelCap, MAX_EXPORT_SCALE);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size.width * scale);
  canvas.height = Math.round(size.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(scale, scale);

  const { width, height } = size;

  // 1. Background
  if (state.bgType === 'solid') {
    ctx.fillStyle = state.bgColor;
  } else {
    const { x1, y1, x2, y2 } = getGradientLine(state.gradientAngle, width, height);
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, state.gradientStart);
    grad.addColorStop(1, state.gradientEnd);
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, width, height);

  // 2. Noise (same tile and scale as the preview)
  if (state.noiseOpacity > 0) {
    const pattern = ctx.createPattern(getNoiseTile(), 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = state.noiseOpacity;
      ctx.scale(frame.noiseScale, frame.noiseScale);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width / frame.noiseScale, height / frame.noiseScale);
      ctx.restore();
    }
  }

  const { x, y, width: w, height: h, radius: r } = frame;

  // 3. Stack layers
  if (state.frameStyle === 'stack') {
    for (const layer of STACK_LAYERS) {
      const o = frame.stackOffset * layer.step;
      ctx.fillStyle = layer.color;
      roundedRect(ctx, x + o, y + o, w - o * 2, h, r);
      ctx.fill();
    }
  }

  // 4. Shadow
  if (state.shadow > 0) {
    ctx.save();
    ctx.shadowColor = SHADOW_COLOR;
    // shadowBlur is in device pixels and ignores the transform.
    ctx.shadowBlur = frame.shadowBlur * scale;
    ctx.shadowOffsetY = frame.shadowOffsetY * scale;
    ctx.fillStyle = '#000';
    roundedRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();
  }

  // 5. Screenshot
  ctx.save();
  roundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();

  // 6. Glass overlay
  if (state.frameStyle === 'glass') {
    ctx.save();
    roundedRect(ctx, x, y, w, h, r);
    ctx.clip();
    const shine = ctx.createLinearGradient(x, y, x, y + h);
    for (const [stop, color] of GLASS_SHINE_STOPS) shine.addColorStop(stop, color);
    ctx.fillStyle = shine;
    ctx.fillRect(x, y, w, h);
    // Inner border (inset so it matches the CSS preview)
    const b = frame.glassBorder;
    roundedRect(ctx, x + b / 2, y + b / 2, w - b, h - b, Math.max(0, r - b / 2));
    ctx.lineWidth = b;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.stroke();
    ctx.restore();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode PNG'))), 'image/png');
  });
};

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
