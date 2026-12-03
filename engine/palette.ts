import { DEFAULT_GRADIENT, Gradient } from '../types';

interface Hsl {
  h: number; // 0–360
  s: number; // 0–1
  l: number; // 0–1
}

const rgbToHsl = (r: number, g: number, b: number): Hsl => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
};

export const hslToHex = ({ h, s, l }: Hsl): string => {
  h = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hueDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

const gradientFrom = (c: Hsl, hueShift = 32): Gradient => {
  const s = clamp(c.s * 1.1, 0.35, 0.8);
  return [hslToHex({ h: c.h, s, l: 0.7 }), hslToHex({ h: c.h + hueShift, s: s * 0.9, l: 0.36 })];
};

/**
 * Picks background gradients that harmonize with the screenshot.
 * Input is RGBA pixel data of a small (e.g. 64×64) downscaled copy.
 */
export const suggestGradients = (data: Uint8ClampedArray): Gradient[] => {
  // Quantize into 4-bit-per-channel buckets.
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    buckets.set(key, e);
    total++;
  }
  if (!total) return [DEFAULT_GRADIENT];

  const candidates = [...buckets.values()]
    .map((e) => {
      const hsl = rgbToHsl(e.r / e.n, e.g / e.n, e.b / e.n);
      // Prefer frequent, saturated, mid-lightness colors.
      const lightPenalty = 1 - Math.abs(hsl.l - 0.5) * 1.4;
      return { hsl, score: (e.n / total) * (0.15 + hsl.s) * Math.max(0.05, lightPenalty) };
    })
    .filter((c) => c.hsl.s > 0.18 && c.hsl.l > 0.12 && c.hsl.l < 0.9)
    .sort((a, b) => b.score - a.score);

  const picked: Hsl[] = [];
  for (const c of candidates) {
    if (picked.every((p) => hueDist(p.h, c.hsl.h) > 28)) picked.push(c.hsl);
    if (picked.length === 3) break;
  }

  if (!picked.length) {
    // Mostly grayscale screenshot: neutral backgrounds.
    return [
      ['#d7dde4', '#55606e'],
      ['#e9e4dc', '#6f6658'],
      ['#2b2f36', '#0d0f12'],
      ['#cfd9df', '#e2ebf0'],
    ];
  }

  const out: Gradient[] = picked.map((c) => gradientFrom(c));
  const main = picked[0];
  out.push(gradientFrom({ ...main, h: main.h + 180 }, -32)); // complementary
  out.push([hslToHex({ h: main.h, s: 0.25, l: 0.92 }), hslToHex({ h: main.h + 20, s: 0.35, l: 0.78 })]); // soft
  out.push([hslToHex({ h: main.h, s: 0.4, l: 0.2 }), hslToHex({ h: main.h + 30, s: 0.5, l: 0.08 })]); // deep
  return out.slice(0, 6);
};
