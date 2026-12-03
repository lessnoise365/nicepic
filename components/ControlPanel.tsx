import React from 'react';
import {
  AspectRatio, DEFAULT_STYLE, ExportSettings, EXPORT_WIDTHS, FrameStyle, Gradient, Style, WindowChrome, BgType,
} from '../types';
import {
  Monitor, Smartphone, Square, Image as ImageIcon, Maximize2, Plus, Layout, Palette, Zap, Command,
  Sparkles, Link2, Bookmark, X, Download, AppWindow, RectangleVertical,
} from 'lucide-react';
import { Lang, Translation } from '../utils/translations';
import { Preset } from '../state/persist';
import { ColorField, FOCUS_RING, Segmented, SectionLabel, Slider, Swatch } from './ui';

interface ControlPanelProps {
  style: Style;
  onStyle: (updates: Partial<Style>, coalesceKey?: string) => void;
  palette?: Gradient[];
  exportSettings: ExportSettings;
  onExportSettings: (s: ExportSettings) => void;
  presets: Preset[];
  onApplyPreset: (p: Preset) => void;
  onSavePreset: () => void;
  onDeletePreset: (id: string) => void;
  onShareStyle: () => void;
  onPickFile: () => void;
  t: Translation;
  lang: Lang;
}

const ASPECT_OPTIONS: AspectRatio[] = ['auto', '16:9', '4:3', '1:1', '4:5', '3:4', '9:16'];

const SOCIAL_SIZES: { label: string; ratio: AspectRatio; width: number }[] = [
  { label: 'X', ratio: '16:9', width: 1600 },
  { label: 'Instagram', ratio: '4:5', width: 1080 },
  { label: '小红书', ratio: '3:4', width: 1242 },
  { label: 'Dribbble', ratio: '4:3', width: 1600 },
];

const GRADIENTS: Gradient[] = [
  ['#ff0080', '#7928ca'], ['#7928ca', '#4c1d95'], ['#fbc2eb', '#a6c1ee'], ['#18181b', '#27272a'],
  ['#ff4d4d', '#f9cb28'], ['#2dd4bf', '#ec4899'], ['#4facfe', '#00f2fe'], ['#a8edea', '#fed6e3'],
  ['#bdc3c7', '#2c3e50'], ['#000000', '#434343'], ['#00c6fb', '#005bea'], ['#30cfd0', '#330867'],
  ['#667eea', '#764ba2'], ['#fdfbfb', '#ebedee'], ['#f6d365', '#fda085'], ['#fa709a', '#fee140'],
  ['#d4fc79', '#96e6a1'], ['#84fab0', '#8fd3f4'], ['#cfd9df', '#e2ebf0'], ['#e0c3fc', '#8ec5fc'],
];

const SOLID_COLORS = [
  '#ffffff', '#e4e4e7', '#a1a1aa', '#18181b',
  '#ef4444', '#f97316', '#f59e0b', '#fbbf24',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
  '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
];

const gradientCss = ([a, b]: Gradient) => `linear-gradient(135deg, ${a}, ${b})`;

const presetBackground = (p: Preset): string => {
  const s = { ...DEFAULT_STYLE, ...p.style };
  if (s.bgType === 'solid') return s.bgColor;
  if (s.bgType === 'auto') return 'conic-gradient(from 200deg, #f472b6, #a78bfa, #38bdf8, #34d399, #fbbf24, #f472b6)';
  return gradientCss([s.gradientStart, s.gradientEnd]);
};

const ControlPanel: React.FC<ControlPanelProps> = ({
  style, onStyle, palette, exportSettings, onExportSettings, presets, onApplyPreset, onSavePreset,
  onDeletePreset, onShareStyle, onPickFile, t, lang,
}) => {
  const presetName = (p: Preset) => (typeof p.name === 'string' ? p.name : p.name[lang]);
  const isGradient = (g: Gradient) => style.gradientStart === g[0] && style.gradientEnd === g[1];

  return (
    <div className="w-full flex flex-col select-none">
      <div className="p-5 pb-2">
        <h1 className="font-semibold text-sm text-white/50 flex items-center gap-2 mb-4 uppercase tracking-wider">
          <Command className="w-3 h-3" />
          {t.settings}
        </h1>
        <button
          onClick={onPickFile}
          className={`group w-full relative overflow-hidden rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white shadow-lg transition-all py-3 active:scale-[0.98] ${FOCUS_RING}`}
        >
          <div className="flex items-center justify-center gap-2 text-sm font-medium">
            <Plus className="w-4 h-4 opacity-70 group-hover:opacity-100" />
            {t.addImage}
          </div>
        </button>
      </div>

      <div className="p-5 space-y-8">
        {/* Presets */}
        <section>
          <SectionLabel icon={<Sparkles className="w-3.5 h-3.5" />} label={t.presets}>
            <div className="flex gap-1">
              <button onClick={onSavePreset} title={t.savePreset} aria-label={t.savePreset}
                className={`p-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/10 ${FOCUS_RING}`}>
                <Bookmark className="w-3.5 h-3.5" />
              </button>
              <button onClick={onShareStyle} title={t.shareStyle} aria-label={t.shareStyle}
                className={`p-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/10 ${FOCUS_RING}`}>
                <Link2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </SectionLabel>
          <div className="grid grid-cols-4 gap-2">
            {presets.map((p) => (
              <div key={p.id} className="relative group/preset">
                <button
                  onClick={() => onApplyPreset(p)}
                  className={`w-full flex flex-col items-center gap-1.5 p-1.5 rounded-xl hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <span className="w-full aspect-[4/3] rounded-lg border border-white/10 shadow-md flex items-center justify-center"
                    style={{ background: presetBackground(p) }}>
                    <span className="w-1/2 h-1/2 rounded-[3px] bg-white/80 shadow" />
                  </span>
                  <span className="text-[10px] text-white/60 truncate max-w-full">{presetName(p)}</span>
                </button>
                {!p.builtIn && (
                  <button
                    onClick={() => onDeletePreset(p.id)}
                    title={t.deletePreset}
                    aria-label={t.deletePreset}
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-zinc-700 text-white/80 hidden group-hover/preset:flex focus:flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Ratio */}
        <section>
          <SectionLabel icon={<Layout className="w-3.5 h-3.5" />} label={t.ratio} />
          <div className="grid grid-cols-4 gap-2">
            {ASPECT_OPTIONS.map((ratio) => (
              <button
                key={ratio}
                onClick={() => onStyle({ aspectRatio: ratio })}
                aria-pressed={style.aspectRatio === ratio}
                className={`flex flex-col items-center justify-center py-2.5 rounded-xl border transition-all ${FOCUS_RING} ${
                  style.aspectRatio === ratio
                    ? 'bg-white/20 border-white/30 text-white'
                    : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10 hover:text-white/80'
                }`}
              >
                {ratioIcon(ratio)}
                <span className="text-[10px] mt-1 font-medium">{ratio}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 items-center">
            <span className="text-[10px] text-white/40 mr-1">{t.social}</span>
            {SOCIAL_SIZES.map((s) => {
              const active = style.aspectRatio === s.ratio && exportSettings.width === s.width;
              return (
                <button
                  key={s.label}
                  onClick={() => {
                    onStyle({ aspectRatio: s.ratio });
                    onExportSettings({ ...exportSettings, width: s.width });
                  }}
                  title={`${s.ratio} · ${s.width}px`}
                  className={`px-2 py-1 rounded-md text-[10px] border transition-colors ${FOCUS_RING} ${
                    active ? 'bg-white/20 border-white/30 text-white' : 'border-white/10 text-white/50 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Adjustments */}
        <section className="space-y-5">
          <SectionLabel icon={<Maximize2 className="w-3.5 h-3.5" />} label={t.adjustments} className="mb-0" />
          <Slider label={t.padding} value={style.padding} max={80} onChange={(v) => onStyle({ padding: v }, 'padding')} />
          <Slider label={t.rounding} value={style.borderRadius} max={100} onChange={(v) => onStyle({ borderRadius: v }, 'radius')} />
          <Slider label={t.shadow} value={style.shadow} max={100} onChange={(v) => onStyle({ shadow: v }, 'shadow')} />
          <div className="space-y-2">
            <span className="text-xs text-white/70 font-medium">{t.frame}</span>
            <Segmented<FrameStyle>
              value={style.frameStyle}
              onChange={(v) => onStyle({ frameStyle: v })}
              options={[
                { value: 'default', label: t.frameDefault },
                { value: 'glass', label: t.frameGlass },
                { value: 'stack', label: t.frameStack },
              ]}
            />
          </div>
          <div className="space-y-2">
            <span className="text-xs text-white/70 font-medium flex items-center gap-1.5"><AppWindow className="w-3.5 h-3.5" />{t.window}</span>
            <Segmented<WindowChrome>
              value={style.chrome}
              onChange={(v) => onStyle({ chrome: v })}
              options={[
                { value: 'none', label: t.chromeNone },
                { value: 'mac', label: t.chromeMac },
                { value: 'browser', label: t.chromeBrowser },
              ]}
            />
            {style.chrome !== 'none' && (
              <Segmented<'light' | 'dark'>
                size="sm"
                value={style.chromeTheme}
                onChange={(v) => onStyle({ chromeTheme: v })}
                options={[{ value: 'light', label: t.light }, { value: 'dark', label: t.dark }]}
              />
            )}
          </div>
        </section>

        {/* Background */}
        <section>
          <SectionLabel icon={<Palette className="w-3.5 h-3.5" />} label={t.background} />
          <div className="mb-4">
            <Segmented<BgType>
              value={style.bgType}
              onChange={(v) => onStyle({ bgType: v })}
              options={[
                { value: 'auto', label: t.bgAuto },
                { value: 'gradient', label: t.gradient },
                { value: 'solid', label: t.solid },
              ]}
            />
          </div>

          {palette && palette.length > 0 && style.bgType !== 'solid' && (
            <div className="mb-4">
              <div className="text-[10px] text-white/40 mb-2">{t.fromImage}</div>
              <div className="grid grid-cols-6 gap-2">
                {palette.map((g, i) => (
                  <Swatch
                    key={g.join()}
                    label={`${t.fromImage} ${i + 1}`}
                    background={gradientCss(g)}
                    active={style.bgType === 'auto' ? i === 0 : isGradient(g)}
                    onClick={() => onStyle({ bgType: 'gradient', gradientStart: g[0], gradientEnd: g[1] })}
                  />
                ))}
              </div>
            </div>
          )}

          {style.bgType === 'auto' && <p className="text-[11px] text-white/40 mb-4">{t.autoHint}</p>}

          {style.bgType === 'gradient' && (
            <div className="grid grid-cols-6 gap-2 mb-5">
              {GRADIENTS.map((g) => (
                <Swatch key={g.join()} label={`${g[0]} → ${g[1]}`} background={gradientCss(g)} active={isGradient(g)}
                  onClick={() => onStyle({ gradientStart: g[0], gradientEnd: g[1] })} />
              ))}
            </div>
          )}

          {style.bgType === 'solid' && (
            <>
              <div className="grid grid-cols-6 gap-2 mb-4">
                {SOLID_COLORS.map((c) => (
                  <Swatch key={c} label={c} background={c} active={style.bgColor === c} onClick={() => onStyle({ bgColor: c })} />
                ))}
              </div>
              <div className="mb-5">
                <ColorField value={style.bgColor} label={t.customColor} onChange={(c) => onStyle({ bgColor: c }, 'bgColor')} />
              </div>
            </>
          )}

          <div className="space-y-5">
            {style.bgType !== 'solid' && (
              <Slider label={t.angle} value={style.gradientAngle} max={360} suffix="°" onChange={(v) => onStyle({ gradientAngle: v }, 'angle')} />
            )}
            <Slider label={t.noiseOpacity} value={style.noiseOpacity * 100} max={50} icon={<Zap className="w-3.5 h-3.5" />}
              onChange={(v) => onStyle({ noiseOpacity: v / 100 }, 'noise')} />
            <Slider label={t.grainSize} value={style.noiseRoughness * 100} max={100}
              onChange={(v) => onStyle({ noiseRoughness: v / 100 }, 'grain')} />
          </div>
        </section>

        {/* Export */}
        <section className="space-y-3 pb-2">
          <SectionLabel icon={<Download className="w-3.5 h-3.5" />} label={t.exportSection} className="mb-1" />
          <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
            <span className="text-xs text-white/60">{t.format}</span>
            <Segmented<'png' | 'jpeg'>
              size="sm"
              value={exportSettings.format}
              onChange={(v) => onExportSettings({ ...exportSettings, format: v })}
              options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPG' }]}
            />
            <span className="text-xs text-white/60">{t.size}</span>
            <Segmented<string>
              size="sm"
              value={String(exportSettings.width)}
              onChange={(v) => onExportSettings({ ...exportSettings, width: v === 'auto' ? 'auto' : Number(v) })}
              options={[
                { value: 'auto', label: t.sizeAuto },
                ...EXPORT_WIDTHS.map((w) => ({ value: String(w), label: w >= 3840 ? '4K' : String(w), title: `${w}px` })),
              ]}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

const ratioIcon = (ratio: AspectRatio) => {
  const cls = 'w-4 h-4';
  switch (ratio) {
    case '16:9': return <Monitor className={cls} />;
    case '4:3': return <Monitor className={`${cls} scale-90`} />;
    case '1:1': return <Square className={cls} />;
    case '4:5': return <RectangleVertical className={cls} />;
    case '3:4': return <Smartphone className={`${cls} scale-90`} />;
    case '9:16': return <Smartphone className={cls} />;
    default: return <ImageIcon className={cls} />;
  }
};

export default ControlPanel;
