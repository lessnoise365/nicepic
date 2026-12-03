import { Annotation, DEFAULT_GRADIENT, FULL_CROP, Gradient, ImageCrop, Style } from '../types';
import { createCanvas, Ctx2D, getContext, getNoiseTile, roundedRectPath } from './canvas';
import { annotationStroke, computeLayout, gradientLine, Layout, Rect } from './layout';

export interface RenderImage {
  /** Pixels to draw: the preview bitmap on screen, the full-resolution bitmap on export. */
  source: CanvasImageSource & { width: number; height: number };
  /** Logical size of the whole screenshot (used for layout so preview and export agree). */
  width: number;
  height: number;
  /** Visible part of the screenshot. */
  crop: ImageCrop;
  palette: Gradient[];
}

export interface RenderInput {
  style: Style;
  image: RenderImage | null;
  annotations: Annotation[];
}

export interface RenderOptions {
  /** Output pixels per design-space pixel. */
  scale: number;
  /** Preview only: highlight this annotation. */
  selectedId?: string | null;
  /** Preview only: show the crop editor with this box (image should be passed uncropped). */
  cropOverlay?: ImageCrop | null;
}

export const SHADOW_COLOR = 'rgba(0, 0, 0, 0.4)';
const STACK_LAYERS = [
  { step: 2, color: 'rgba(255,255,255,0.16)' },
  { step: 1, color: 'rgba(255,255,255,0.49)' },
];
const CHROME_COLORS = {
  light: { bar: '#ececee', line: 'rgba(0,0,0,0.08)', pill: '#ffffff' },
  dark: { bar: '#2a2a2e', line: 'rgba(255,255,255,0.06)', pill: '#3a3a3f' },
};
const TRAFFIC_LIGHTS = ['#ff5f57', '#febc2e', '#28c840'];

export const resolveBackground = (style: Style, palette: Gradient[] | undefined): Gradient | string => {
  if (style.bgType === 'solid') return style.bgColor;
  if (style.bgType === 'auto') return palette?.[0] ?? DEFAULT_GRADIENT;
  return [style.gradientStart, style.gradientEnd];
};

export const layoutFor = (input: Pick<RenderInput, 'style' | 'image'>): Layout => {
  const img = input.image;
  const c = img?.crop ?? FULL_CROP;
  const L = computeLayout(input.style, (img?.width ?? 0) * c.w, (img?.height ?? 0) * c.h);
  const width = L.image.width / c.w;
  const height = L.image.height / c.h;
  return { ...L, content: { x: L.image.x - c.x * width, y: L.image.y - c.y * height, width, height } };
};

/** Draws the full scene. Used for both the on-screen preview and the exported file. */
export const render = (ctx: Ctx2D, input: RenderInput, opts: RenderOptions): Layout => {
  const { style, image } = input;
  const L = layoutFor(input);
  const { scale } = opts;

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawBackground(ctx, style, image?.palette, L);

  if (image) {
    const { card, radius: r } = L;

    if (style.frameStyle === 'stack') {
      for (const layer of STACK_LAYERS) {
        const o = L.stackOffset * layer.step;
        ctx.fillStyle = layer.color;
        roundedRectPath(ctx, card.x + o, card.y + o, card.width - o * 2, card.height, r);
        ctx.fill();
      }
    }

    if (style.shadow > 0) {
      ctx.save();
      ctx.shadowColor = SHADOW_COLOR;
      // Shadow parameters are in device pixels and ignore the transform.
      ctx.shadowBlur = L.shadowBlur * scale;
      ctx.shadowOffsetY = L.shadowOffsetY * scale;
      ctx.fillStyle = '#000';
      roundedRectPath(ctx, card.x, card.y, card.width, card.height, r);
      ctx.fill();
      ctx.restore();
    }

    // Everything inside the card is clipped to its rounded shape.
    ctx.save();
    roundedRectPath(ctx, card.x, card.y, card.width, card.height, r);
    ctx.clip();

    if (style.chrome !== 'none') drawChrome(ctx, style, L);

    const { source: src, crop: c } = image;
    ctx.drawImage(src, c.x * src.width, c.y * src.height, c.w * src.width, c.h * src.height, L.image.x, L.image.y, L.image.width, L.image.height);

    for (const a of input.annotations) {
      if (a.kind === 'pixelate' || a.kind === 'blur') drawRedaction(ctx, a, image, L);
    }

    if (style.frameStyle === 'glass') {
      const shine = ctx.createLinearGradient(0, card.y, 0, card.y + card.height);
      shine.addColorStop(0, 'rgba(255,255,255,0.4)');
      shine.addColorStop(0.5, 'rgba(255,255,255,0)');
      shine.addColorStop(1, 'rgba(255,255,255,0.1)');
      ctx.fillStyle = shine;
      ctx.fillRect(card.x, card.y, card.width, card.height);
      const b = L.glassBorder;
      roundedRectPath(ctx, card.x + b / 2, card.y + b / 2, card.width - b, card.height - b, Math.max(0, r - b / 2));
      ctx.lineWidth = b;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.stroke();
    }
    ctx.restore();

    // Arrows and boxes may extend past the screenshot onto the background.
    for (const a of input.annotations) {
      if (a.kind === 'arrow') drawArrow(ctx, a, L);
      else if (a.kind === 'box') drawBox(ctx, a, L);
    }

    const selected = opts.selectedId ? input.annotations.find((a) => a.id === opts.selectedId) : undefined;
    if (selected) drawSelection(ctx, selected, L, scale);
    if (opts.cropOverlay) drawCropOverlay(ctx, opts.cropOverlay, L, scale);
  }

  ctx.restore();
  return L;
};

const drawBackground = (ctx: Ctx2D, style: Style, palette: Gradient[] | undefined, L: Layout) => {
  const bg = resolveBackground(style, palette);
  if (typeof bg === 'string') {
    ctx.fillStyle = bg;
  } else {
    const { x1, y1, x2, y2 } = gradientLine(style.gradientAngle, L.width, L.height);
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, bg[0]);
    grad.addColorStop(1, bg[1]);
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, L.width, L.height);

  if (style.noiseOpacity > 0) {
    const pattern = ctx.createPattern(getNoiseTile() as CanvasImageSource, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = style.noiseOpacity;
      ctx.scale(L.noiseScale, L.noiseScale);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, L.width / L.noiseScale, L.height / L.noiseScale);
      ctx.restore();
    }
  }
};

const drawChrome = (ctx: Ctx2D, style: Style, L: Layout) => {
  const { card, chromeHeight: h } = L;
  const c = CHROME_COLORS[style.chromeTheme];
  ctx.fillStyle = c.bar;
  ctx.fillRect(card.x, card.y, card.width, h);
  ctx.fillStyle = c.line;
  ctx.fillRect(card.x, card.y + h - Math.max(1, h * 0.02), card.width, Math.max(1, h * 0.02));

  const dotR = (style.chrome === 'browser' ? 0.13 : 0.17) * h;
  const gap = dotR * 3.2;
  const cy = card.y + h / 2;
  TRAFFIC_LIGHTS.forEach((color, i) => {
    ctx.beginPath();
    ctx.arc(card.x + h * 0.55 + i * gap, cy, dotR, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  });

  if (style.chrome === 'browser') {
    const pillH = h * 0.52;
    const pillW = Math.min(card.width * 0.5, card.width - h * 4);
    if (pillW > 0) {
      ctx.fillStyle = c.pill;
      roundedRectPath(ctx, card.x + (card.width - pillW) / 2, cy - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();
    }
  }
};

/* ---------- Annotations ---------- */

export const toDesign = (L: Layout, nx: number, ny: number) => ({
  x: L.content.x + nx * L.content.width,
  y: L.content.y + ny * L.content.height,
});

export const annotationRect = (a: Annotation, L: Layout): Rect => {
  const p1 = toDesign(L, Math.min(a.x1, a.x2), Math.min(a.y1, a.y2));
  const p2 = toDesign(L, Math.max(a.x1, a.x2), Math.max(a.y1, a.y2));
  return { x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y };
};

const drawArrow = (ctx: Ctx2D, a: Annotation, L: Layout) => {
  const from = toDesign(L, a.x1, a.y1);
  const to = toDesign(L, a.x2, a.y2);
  const w = annotationStroke(a.size, L.minDim);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const head = Math.min(w * 4.5, len * 0.6);

  ctx.save();
  ctx.strokeStyle = a.color;
  ctx.fillStyle = a.color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x - Math.cos(angle) * head * 0.6, to.y - Math.sin(angle) * head * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - head * Math.cos(angle - 0.45), to.y - head * Math.sin(angle - 0.45));
  ctx.lineTo(to.x - head * Math.cos(angle + 0.45), to.y - head * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = w * 0.5;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

const drawBox = (ctx: Ctx2D, a: Annotation, L: Layout) => {
  const r = annotationRect(a, L);
  const w = annotationStroke(a.size, L.minDim);
  ctx.save();
  ctx.strokeStyle = a.color;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  roundedRectPath(ctx, r.x, r.y, r.width, r.height, w * 1.5);
  ctx.stroke();
  ctx.restore();
};

/** Pixelate/blur a region using the screenshot's own pixels (irreversible in the output). */
const drawRedaction = (ctx: Ctx2D, a: Annotation, image: RenderImage, L: Layout) => {
  const x1 = Math.max(0, Math.min(a.x1, a.x2));
  const y1 = Math.max(0, Math.min(a.y1, a.y2));
  const x2 = Math.min(1, Math.max(a.x1, a.x2));
  const y2 = Math.min(1, Math.max(a.y1, a.y2));
  if (x2 <= x1 || y2 <= y1) return;

  const src = image.source;
  const sx = x1 * src.width;
  const sy = y1 * src.height;
  const sw = Math.max(1, (x2 - x1) * src.width);
  const sh = Math.max(1, (y2 - y1) * src.height);
  const d1 = toDesign(L, x1, y1);
  const dw = (x2 - x1) * L.content.width;
  const dh = (y2 - y1) * L.content.height;

  // Block size is defined in design space so the effect looks the same at any output size.
  const sizeMul = a.size === 's' ? 0.6 : a.size === 'm' ? 1 : 1.6;
  const block = L.minDim * (a.kind === 'pixelate' ? 0.022 : 0.03) * sizeMul;
  const bx = Math.max(1, Math.round(dw / block));
  const by = Math.max(1, Math.round(dh / block));

  const small = createCanvas(bx, by);
  const sctx = getContext(small);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(src, sx, sy, sw, sh, 0, 0, bx, by);

  ctx.save();
  ctx.beginPath();
  ctx.rect(d1.x, d1.y, dw, dh);
  ctx.clip();
  if (a.kind === 'pixelate') {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small as CanvasImageSource, 0, 0, bx, by, d1.x, d1.y, dw, dh);
  } else {
    // Upscale in two smooth steps for a soft blur; draw slightly oversized to avoid edge fade.
    const mid = createCanvas(bx * 4, by * 4);
    const mctx = getContext(mid);
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(small as CanvasImageSource, 0, 0, bx * 4, by * 4);
    ctx.imageSmoothingEnabled = true;
    const pad = block / 2;
    ctx.drawImage(mid as CanvasImageSource, 0, 0, bx * 4, by * 4, d1.x - pad, d1.y - pad, dw + pad * 2, dh + pad * 2);
  }
  ctx.restore();
};

const drawSelection = (ctx: Ctx2D, a: Annotation, L: Layout, scale: number) => {
  const px = 1 / scale; // one screen pixel in design space
  ctx.save();
  ctx.lineWidth = 1.5 * px;
  ctx.strokeStyle = '#38bdf8';
  ctx.fillStyle = '#ffffff';
  if (a.kind === 'arrow') {
    for (const p of [toDesign(L, a.x1, a.y1), toDesign(L, a.x2, a.y2)]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 * px, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    const r = annotationRect(a, L);
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.strokeRect(r.x - 4 * px, r.y - 4 * px, r.width + 8 * px, r.height + 8 * px);
  }
  ctx.restore();
};

/** Crop editor: dims the area outside the box, draws a frame, thirds and handles. */
const drawCropOverlay = (ctx: Ctx2D, crop: ImageCrop, L: Layout, scale: number) => {
  const px = 1 / scale;
  const { image: I } = L;
  const r = { x: I.x + crop.x * I.width, y: I.y + crop.y * I.height, w: crop.w * I.width, h: crop.h * I.height };

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.rect(I.x, I.y, I.width, I.height);
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.fill('evenodd');

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = px;
  ctx.beginPath();
  for (const f of [1 / 3, 2 / 3]) {
    ctx.moveTo(r.x + r.w * f, r.y);
    ctx.lineTo(r.x + r.w * f, r.y + r.h);
    ctx.moveTo(r.x, r.y + r.h * f);
    ctx.lineTo(r.x + r.w, r.y + r.h * f);
  }
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * px;
  ctx.strokeRect(r.x, r.y, r.w, r.h);

  // Corner brackets
  const len = Math.min(18 * px, r.w / 3, r.h / 3);
  ctx.lineWidth = 4 * px;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w, r.y, -1, 1], [r.x, r.y + r.h, 1, -1], [r.x + r.w, r.y + r.h, -1, -1]]) {
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
  }
  ctx.stroke();
  // Edge midpoints
  ctx.beginPath();
  for (const [cx, cy, horiz] of [[r.x + r.w / 2, r.y, 1], [r.x + r.w / 2, r.y + r.h, 1], [r.x, r.y + r.h / 2, 0], [r.x + r.w, r.y + r.h / 2, 0]]) {
    const h = Math.min(10 * px, (horiz ? r.w : r.h) / 4);
    if (horiz) { ctx.moveTo(cx - h, cy); ctx.lineTo(cx + h, cy); } else { ctx.moveTo(cx, cy - h); ctx.lineTo(cx, cy + h); }
  }
  ctx.stroke();
  ctx.restore();
};
