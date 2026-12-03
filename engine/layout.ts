import { ASPECT_RATIOS, Style } from '../types';

/**
 * All rendering happens in a "design space" whose longest side is BASE_SIZE.
 * The preview draws it scaled to the screen; the export draws it scaled to the
 * output resolution. Same function, same math, so they always match.
 */
export const BASE_SIZE = 2400;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layout {
  width: number;
  height: number;
  minDim: number;
  /** The whole "card": window chrome + screenshot. */
  card: Rect;
  /** The visible (cropped) screenshot, below the chrome bar if any. */
  image: Rect;
  /** Where the whole uncropped screenshot would sit. Annotations are positioned against this. */
  content: Rect;
  chromeHeight: number;
  radius: number;
  shadowBlur: number;
  shadowOffsetY: number;
  stackOffset: number;
  glassBorder: number;
  noiseScale: number;
}

type LayoutStyle = Pick<Style, 'aspectRatio' | 'padding' | 'borderRadius' | 'shadow' | 'chrome' | 'noiseRoughness'>;

/** Chrome bar height as a fraction of the card width. */
export const chromeBarRatio = (chrome: Style['chrome']) => (chrome === 'none' ? 0 : chrome === 'browser' ? 0.05 : 0.038);

export const computeLayout = (style: LayoutStyle, imgW: number, imgH: number): Layout => {
  const hasImage = imgW > 0 && imgH > 0;
  // Tall screenshots get a proportionally taller bar so it doesn't look like a sliver.
  const k = chromeBarRatio(style.chrome) * (hasImage ? Math.min(2.5, Math.max(1, (0.8 * imgH) / imgW)) : 1);
  // card height = cardWidth * (imgH / imgW + k)
  const cardRatio = hasImage ? 1 / (imgH / imgW + k) : 4 / 3;

  const ratio = style.aspectRatio === 'auto' ? cardRatio : ASPECT_RATIOS[style.aspectRatio];
  const width = ratio >= 1 ? BASE_SIZE : BASE_SIZE * ratio;
  const height = ratio >= 1 ? BASE_SIZE / ratio : BASE_SIZE;
  const minDim = Math.min(width, height);

  const padding = (style.padding / 100) * (minDim * 0.4);
  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);

  let cardW: number;
  let cardH: number;
  if (cardRatio > availW / availH) {
    cardW = availW;
    cardH = availW / cardRatio;
  } else {
    cardH = availH;
    cardW = availH * cardRatio;
  }
  const chromeHeight = cardW * k;
  const card = { x: (width - cardW) / 2, y: (height - cardH) / 2, width: cardW, height: cardH };

  const image = { x: card.x, y: card.y + chromeHeight, width: cardW, height: cardH - chromeHeight };
  return {
    width,
    height,
    minDim,
    card,
    image,
    content: image,
    chromeHeight,
    radius: Math.min((style.borderRadius / 100) * (minDim * 0.08), cardW / 2, cardH / 2),
    shadowBlur: (style.shadow / 100) * (minDim * 0.15),
    shadowOffsetY: (style.shadow / 100) * (minDim * 0.06),
    stackOffset: minDim * 0.02,
    glassBorder: Math.max(1, minDim * 0.002),
    noiseScale: 0.8 + style.noiseRoughness * 1.2,
  };
};

/** Linear-gradient endpoints equivalent to CSS `linear-gradient(<angle>deg, ...)`. */
export const gradientLine = (angleDeg: number, width: number, height: number) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const length = Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad));
  const dx = (Math.cos(rad) * length) / 2;
  const dy = (Math.sin(rad) * length) / 2;
  return { x1: width / 2 - dx, y1: height / 2 - dy, x2: width / 2 + dx, y2: height / 2 + dy };
};

/** Stroke width of annotations in design-space pixels. */
export const annotationStroke = (size: 's' | 'm' | 'l', minDim: number) =>
  minDim * (size === 's' ? 0.004 : size === 'm' ? 0.007 : 0.011);
