import { DEFAULT_EXPORT, DEFAULT_STYLE, ExportSettings, Style } from '../types';

const STYLE_KEY = 'nicepic-style-v1';
const EXPORT_KEY = 'nicepic-export-v1';
const PRESETS_KEY = 'nicepic-presets-v1';

const read = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable or full */
  }
};

/** Keeps only known keys whose type matches the default, so bad data can't break rendering. */
export const sanitizeStyle = (input: unknown, base: Style = DEFAULT_STYLE): Style => {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  for (const key of Object.keys(DEFAULT_STYLE) as (keyof Style)[]) {
    const v = (input as Record<string, unknown>)[key];
    if (typeof v === typeof DEFAULT_STYLE[key] && !(typeof v === 'number' && !Number.isFinite(v))) {
      (out as Record<string, unknown>)[key] = v;
    }
  }
  return out;
};

export const loadStyle = (): Style => {
  const fromLink = readStyleFromUrl();
  if (fromLink) return fromLink;
  return sanitizeStyle(read(STYLE_KEY));
};
export const saveStyle = (style: Style) => write(STYLE_KEY, style);

export const loadExportSettings = (): ExportSettings => {
  const v = read(EXPORT_KEY) as Partial<ExportSettings> | null;
  return {
    format: v?.format === 'jpeg' ? 'jpeg' : 'png',
    width: typeof v?.width === 'number' && v.width > 0 ? v.width : DEFAULT_EXPORT.width,
  };
};
export const saveExportSettings = (s: ExportSettings) => write(EXPORT_KEY, s);

/* ---------- Presets ---------- */

export interface Preset {
  id: string;
  name: string | { en: string; zh: string };
  style: Partial<Style>;
  builtIn?: boolean;
}

export const BUILT_IN_PRESETS: Preset[] = [
  { id: 'smart', builtIn: true, name: { en: 'Smart', zh: '智能' }, style: { bgType: 'auto' } },
  {
    id: 'mac', builtIn: true, name: { en: 'macOS', zh: 'macOS' },
    style: { chrome: 'mac', chromeTheme: 'light', bgType: 'gradient', gradientStart: '#a8edea', gradientEnd: '#fed6e3', padding: 12, shadow: 45, borderRadius: 14 },
  },
  {
    id: 'midnight', builtIn: true, name: { en: 'Midnight', zh: '午夜' },
    style: { chrome: 'mac', chromeTheme: 'dark', bgType: 'gradient', gradientStart: '#30cfd0', gradientEnd: '#330867', shadow: 60, noiseOpacity: 0.15 },
  },
  {
    id: 'browser', builtIn: true, name: { en: 'Browser', zh: '浏览器' },
    style: { chrome: 'browser', chromeTheme: 'light', bgType: 'gradient', gradientStart: '#e0c3fc', gradientEnd: '#8ec5fc', shadow: 40, borderRadius: 12 },
  },
  {
    id: 'sunset', builtIn: true, name: { en: 'Sunset', zh: '日落' },
    style: { bgType: 'gradient', gradientStart: '#f6d365', gradientEnd: '#fda085', borderRadius: 18, shadow: 40, padding: 14 },
  },
  {
    id: 'minimal', builtIn: true, name: { en: 'Minimal', zh: '极简' },
    style: { bgType: 'solid', bgColor: '#f4f4f5', noiseOpacity: 0, shadow: 20, padding: 8, borderRadius: 8 },
  },
  {
    id: 'glass', builtIn: true, name: { en: 'Glass', zh: '玻璃' },
    style: { bgType: 'gradient', gradientStart: '#667eea', gradientEnd: '#764ba2', frameStyle: 'glass', shadow: 40 },
  },
  {
    id: 'stack', builtIn: true, name: { en: 'Stack', zh: '叠层' },
    style: { bgType: 'gradient', gradientStart: '#ff0080', gradientEnd: '#7928ca', frameStyle: 'stack', shadow: 30, padding: 14 },
  },
];

/** Presets don't change the canvas ratio, so switching style never reflows the layout. */
export const applyPreset = (current: Style, preset: Preset): Style =>
  sanitizeStyle({ ...DEFAULT_STYLE, ...preset.style, aspectRatio: current.aspectRatio });

export const loadUserPresets = (): Preset[] => {
  const v = read(PRESETS_KEY);
  if (!Array.isArray(v)) return [];
  return v
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({ id: p.id, name: p.name, style: sanitizeStyle(p.style) }));
};
export const saveUserPresets = (presets: Preset[]) =>
  write(PRESETS_KEY, presets.map(({ id, name, style }) => ({ id, name, style })));

/* ---------- Share links ---------- */

const toBase64Url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export const styleShareUrl = (style: Style): string => {
  // Only encode what differs from the defaults to keep links short.
  const diff: Partial<Style> = {};
  for (const key of Object.keys(style) as (keyof Style)[]) {
    if (style[key] !== DEFAULT_STYLE[key]) (diff as Record<string, unknown>)[key] = style[key];
  }
  const url = new URL(window.location.href);
  url.hash = `style=${toBase64Url(JSON.stringify(diff))}`;
  return url.toString();
};

const readStyleFromUrl = (): Style | null => {
  const match = window.location.hash.match(/style=([\w-]+)/);
  if (!match) return null;
  try {
    const style = sanitizeStyle(JSON.parse(fromBase64Url(match[1])));
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return style;
  } catch {
    return null;
  }
};
