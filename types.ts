export type AspectRatio = 'auto' | '16:9' | '4:3' | '1:1' | '4:5' | '3:4' | '9:16';
export type FrameStyle = 'default' | 'glass' | 'stack';
export type WindowChrome = 'none' | 'mac' | 'browser';
export type ChromeTheme = 'light' | 'dark';
export type BgType = 'auto' | 'gradient' | 'solid';

/** Visual style. Serializable: used for undo/redo, presets, persistence and share links. */
export interface Style {
  aspectRatio: AspectRatio;
  padding: number; // 0–80
  borderRadius: number; // 0–100
  shadow: number; // 0–100
  frameStyle: FrameStyle;
  chrome: WindowChrome;
  chromeTheme: ChromeTheme;

  bgType: BgType;
  bgColor: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  noiseOpacity: number; // 0–0.5
  noiseRoughness: number; // 0–1
}

export type AnnotationKind = 'arrow' | 'box' | 'pixelate' | 'blur';
export type AnnotationSize = 's' | 'm' | 'l';

/** Coordinates are normalized to the screenshot (0–1), so annotations follow layout changes. */
export interface Annotation {
  id: string;
  kind: AnnotationKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  size: AnnotationSize;
}

export type Gradient = [string, string];

/** User crop, as fractions (0–1) of the screenshot. */
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: ImageCrop = { x: 0, y: 0, w: 1, h: 1 };

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A loaded screenshot. The full-resolution pixels stay in `blob` and are decoded only for export. */
export interface ImageItem {
  id: string;
  name: string;
  blob: Blob;
  crop: CropRect; // area of the decoded blob to use (after trimming transparent borders)
  width: number;
  height: number;
  preview: ImageBitmap; // downscaled copy for fast on-screen rendering
  thumb: string; // small data URL for the thumbnail strip
  palette: Gradient[]; // background suggestions derived from the image
}

export type ExportFormat = 'png' | 'jpeg';

export interface ExportSettings {
  format: ExportFormat;
  width: 'auto' | number; // 'auto' keeps the screenshot at (up to) native resolution
}

export const ASPECT_RATIOS: Record<Exclude<AspectRatio, 'auto'>, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '4:5': 4 / 5,
  '3:4': 3 / 4,
  '9:16': 9 / 16,
};

export const DEFAULT_GRADIENT: Gradient = ['#bdc3c7', '#2c3e50'];

export const DEFAULT_STYLE: Style = {
  aspectRatio: 'auto',
  padding: 10,
  borderRadius: 10,
  shadow: 30,
  frameStyle: 'default',
  chrome: 'none',
  chromeTheme: 'light',
  bgType: 'auto',
  bgColor: '#18181b',
  gradientStart: DEFAULT_GRADIENT[0],
  gradientEnd: DEFAULT_GRADIENT[1],
  gradientAngle: 135,
  noiseOpacity: 0.1,
  noiseRoughness: 0.4,
};

export const DEFAULT_EXPORT: ExportSettings = { format: 'png', width: 'auto' };

export const EXPORT_WIDTHS = [1080, 1600, 2400, 3840] as const;

export const MAX_IMAGES = 50;
