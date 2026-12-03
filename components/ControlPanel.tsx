import React, { useEffect, useState } from 'react';
import { AppState, AspectRatio, FrameStyle } from '../types';
import {
  Monitor, Smartphone, Square, Image as ImageIcon,
  Maximize2, Upload, Layout, Palette, Zap, Command
} from 'lucide-react';
import { Translation } from '../utils/translations';

interface ControlPanelProps {
  state: AppState;
  onChange: (updates: Partial<AppState>) => void;
  onPickFile: () => void;
  t: Translation;
}

const ASPECT_OPTIONS: AspectRatio[] = ['16:9', '4:3', '1:1', '3:4', '9:16', 'auto'];
const FRAME_OPTIONS: FrameStyle[] = ['default', 'glass', 'stack'];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';

const GRADIENTS: [string, string][] = [
  ['#ff0080', '#7928ca'], 
  ['#7928ca', '#4c1d95'], 
  ['#fbc2eb', '#a6c1ee'], 
  ['#18181b', '#27272a'], 

  ['#ff4d4d', '#f9cb28'], 
  ['#2dd4bf', '#ec4899'], 
  ['#4facfe', '#00f2fe'], 
  ['#a8edea', '#fed6e3'], 

  ['#bdc3c7', '#2c3e50'], 
  ['#000000', '#434343'], 
  ['#00c6fb', '#005bea'], 
  ['#30cfd0', '#330867'], 

  ['#667eea', '#764ba2'], 
  ['#fdfbfb', '#ebedee'], 
  ['#f6d365', '#fda085'], 
  ['#fa709a', '#fee140'], 

  ['#d4fc79', '#96e6a1'], 
  ['#84fab0', '#8fd3f4'], 
  ['#cfd9df', '#e2ebf0'], 
  ['#e0c3fc', '#8ec5fc'], 
];

const SOLID_COLORS = [
  '#ffffff', '#e4e4e7', '#a1a1aa', '#18181b', 
  '#ef4444', '#f97316', '#f59e0b', '#fbbf24', 
  '#84cc16', '#22c55e', '#10b981', '#14b8a6', 
  '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1', 
  '#8b5cf6', '#a855f7', '#d946ef', '#ec4899'
];

const ControlPanel: React.FC<ControlPanelProps> = ({ state, onChange, onPickFile, t }) => {
  const frameLabels: Record<FrameStyle, string> = {
    default: t.frameDefault,
    glass: t.frameGlass,
    stack: t.frameStack,
  };

  return (
    <div className="w-full h-full flex flex-col select-none">
      {/* Header */}
      <div className="p-4 lg:p-6 pb-2">
        <h1 className="font-semibold text-sm text-white/50 flex items-center gap-2 mb-4 lg:mb-6 uppercase tracking-wider">
          <Command className="w-3 h-3" />
          {t.settings}
        </h1>
        
        <button 
           onClick={onPickFile}
           className="group w-full relative overflow-hidden rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white shadow-lg transition-all py-3.5 active:scale-[0.98]"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
          <div className="flex items-center justify-center gap-2 text-sm font-medium">
            <Upload className="w-4 h-4 opacity-70 group-hover:opacity-100" />
            {state.imageSrc ? t.replaceImage : t.uploadImage}
          </div>
        </button>
      </div>

      <div className="flex-1 p-4 lg:p-6 space-y-8">
        
        {/* Dimensions */}
        <section>
          <SectionLabel icon={<Layout className="w-3.5 h-3.5" />} label={t.ratio} />
          <div className="grid grid-cols-3 gap-2">
            {ASPECT_OPTIONS.map((ratio) => (
              <button
                key={ratio}
                onClick={() => onChange({ aspectRatio: ratio })}
                aria-pressed={state.aspectRatio === ratio}
                className={`relative flex flex-col items-center justify-center py-3 rounded-xl border transition-all duration-300 ${FOCUS_RING} ${
                  state.aspectRatio === ratio
                    ? 'bg-white/20 border-white/30 text-white shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
                    : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10 hover:text-white/80'
                }`}
              >
                <div className={`${state.aspectRatio === ratio ? 'text-white' : 'opacity-70'}`}>
                  {getIconForRatio(ratio)}
                </div>
                <span className="text-[10px] mt-1.5 font-medium">{ratio}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Image Appearance */}
        <section className="space-y-6">
          <SectionLabel icon={<Maximize2 className="w-3.5 h-3.5" />} label={t.adjustments} />
          
          <div className="space-y-6 px-1">
            <ControlSlider 
                label={t.padding}
                value={state.padding} 
                max={80} 
                onChange={(v) => onChange({ padding: v })} 
            />
            <ControlSlider 
                label={t.rounding} 
                value={state.borderRadius} 
                max={100} 
                onChange={(v) => onChange({ borderRadius: v })} 
            />
            <ControlSlider 
                label={t.shadow} 
                value={state.shadow} 
                max={100} 
                onChange={(v) => onChange({ shadow: v })} 
            />
            <div className="space-y-3">
              <span className="text-xs text-white/70 font-medium">{t.frame}</span>
              <div className="grid grid-cols-3 gap-1 bg-black/30 p-1 rounded-lg border border-white/10">
                {FRAME_OPTIONS.map((style) => (
                  <button
                    key={style}
                    onClick={() => onChange({ frameStyle: style })}
                    aria-pressed={state.frameStyle === style}
                    className={`py-1.5 rounded-[6px] text-[11px] font-semibold transition-all ${FOCUS_RING} ${
                      state.frameStyle === style ? 'bg-white/20 text-white shadow-sm' : 'text-white/40 hover:text-white/70'
                    }`}
                  >
                    {frameLabels[style]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Background */}
        <section>
          <div className="flex items-center justify-between mb-4">
             <SectionLabel icon={<Palette className="w-3.5 h-3.5" />} label={t.background} className="mb-0" />
             
             {/* Toggle Switch */}
             <div className="flex bg-black/30 p-1 rounded-lg border border-white/10">
              <button
                onClick={() => onChange({ bgType: 'gradient' })}
                aria-pressed={state.bgType === 'gradient'}
                className={`px-3 py-1 rounded-[6px] text-[10px] font-semibold transition-all ${FOCUS_RING} ${
                    state.bgType === 'gradient' 
                    ? 'bg-white/20 text-white shadow-sm' 
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                {t.gradient}
              </button>
              <button
                onClick={() => onChange({ bgType: 'solid' })}
                aria-pressed={state.bgType === 'solid'}
                className={`px-3 py-1 rounded-[6px] text-[10px] font-semibold transition-all ${FOCUS_RING} ${
                    state.bgType === 'solid' 
                    ? 'bg-white/20 text-white shadow-sm' 
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                {t.solid}
              </button>
            </div>
          </div>

          {state.bgType === 'gradient' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-6 gap-2">
                {GRADIENTS.map(([start, end]) => (
                  <button
                    key={`${start}-${end}`}
                    onClick={() => onChange({ gradientStart: start, gradientEnd: end })}
                    aria-label={`${start} → ${end}`}
                    aria-pressed={state.gradientStart === start && state.gradientEnd === end}
                    className={`w-full aspect-square rounded-full shadow-md relative transition-all hover:scale-110 border border-white/10 ${FOCUS_RING} ${
                      state.gradientStart === start && state.gradientEnd === end 
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-black/50 scale-110' 
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ background: `linear-gradient(135deg, ${start}, ${end})` }}
                  >
                  </button>
                ))}
              </div>
               <ControlSlider 
                label={t.angle} 
                value={state.gradientAngle} 
                max={360} 
                suffix="°"
                onChange={(v) => onChange({ gradientAngle: v })} 
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-6 gap-2 mb-4">
                {SOLID_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => onChange({ bgColor: color })}
                    aria-label={color}
                    aria-pressed={state.bgColor === color}
                    className={`w-full aspect-square rounded-full shadow-md relative transition-all hover:scale-110 border border-white/10 ${FOCUS_RING} ${
                      state.bgColor === color 
                         ? 'ring-2 ring-white ring-offset-2 ring-offset-black/50 scale-110' 
                         : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: color }}
                  >
                     {state.bgColor === color && color === '#ffffff' && (
                       <div className="absolute inset-0 border border-black/10 rounded-full"></div>
                     )}
                  </button>
                ))}
              </div>
              <ColorField value={state.bgColor} label={t.customColor} onChange={(c) => onChange({ bgColor: c })} />
            </>
          )}

          <div className="mt-8 pt-6 border-t border-white/10 space-y-6 pb-6 lg:pb-0">
             <ControlSlider 
                label={t.noiseOpacity} 
                value={state.noiseOpacity * 100} 
                max={50} 
                icon={<Zap className="w-3.5 h-3.5" />}
                onChange={(v) => onChange({ noiseOpacity: v / 100 })} 
              />
              <ControlSlider 
                label={t.grainSize} 
                value={state.noiseRoughness * 100} 
                max={100} 
                onChange={(v) => onChange({ noiseRoughness: v / 100 })} 
              />
          </div>
        </section>
      </div>
    </div>
  );
};

const SectionLabel = ({ icon, label, className = "mb-4" }: { icon: React.ReactNode, label: string, className?: string }) => (
  <div className={`flex items-center gap-2 text-[11px] font-bold text-white/40 uppercase tracking-widest ${className}`}>
    {icon}
    {label}
  </div>
);

interface ControlSliderProps {
  label: string;
  value: number;
  max: number;
  min?: number;
  suffix?: string;
  icon?: React.ReactNode;
  onChange: (value: number) => void;
}

const ControlSlider = ({ label, value, max, min = 0, suffix = '', onChange, icon }: ControlSliderProps) => {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-3 group">
      <div className="flex justify-between text-xs">
        <span className="text-white/70 font-medium transition-colors flex items-center gap-1.5">
          {icon} {label}
        </span>
        <span className="text-white/50 font-mono text-[10px] bg-white/5 px-2 py-0.5 rounded-md border border-white/5">{Math.round(value)}{suffix}</span>
      </div>

      <div className="relative h-6 w-full flex items-center cursor-pointer">
        {/* Track */}
        <div className="absolute w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full" style={{ width: `${pct}%` }} />
        </div>

        {/* Native input drives interaction and keyboard/a11y support */}
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        />

        {/* Visible thumb */}
        <div
          className="absolute h-4 w-4 bg-white rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.3)] pointer-events-none transition-transform group-hover:scale-125 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-300 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-black"
          style={{ left: `calc(${pct}% - 8px)` }}
        />
      </div>
    </div>
  );
};

/** Hex input + native color picker. Only valid #rrggbb values are committed. */
const ColorField = ({ value, label, onChange }: { value: string; label: string; onChange: (color: string) => void }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commitText = (text: string) => {
    let next = text.trim();
    if (next && !next.startsWith('#')) next = `#${next}`;
    setDraft(next);
    if (HEX_COLOR.test(next)) onChange(next.toLowerCase());
  };

  return (
    <div className="flex items-center gap-2 bg-white/5 p-2 rounded-xl border border-white/10 focus-within:border-white/30">
      <label
        className="relative w-6 h-6 shrink-0 rounded-lg border border-white/10 shadow-sm cursor-pointer overflow-hidden"
        style={{ backgroundColor: value }}
        title={label}
      >
        <input
          type="color"
          value={HEX_COLOR.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </label>
      <input
        type="text"
        value={draft}
        maxLength={7}
        spellCheck={false}
        aria-label={label}
        onChange={(e) => commitText(e.target.value)}
        onBlur={() => setDraft(value)}
        className={`bg-transparent text-xs font-mono w-full focus:outline-none uppercase ${HEX_COLOR.test(draft) ? 'text-white/80' : 'text-red-300'}`}
      />
    </div>
  );
};

const getIconForRatio = (ratio: AspectRatio) => {
  switch (ratio) {
    case '16:9': return <Monitor className="w-4 h-4" />;
    case '9:16': return <Smartphone className="w-4 h-4" />;
    case '4:3': return <Monitor className="w-4 h-4 scale-90" />;
    case '3:4': return <Smartphone className="w-4 h-4 scale-90" />;
    case '1:1': return <Square className="w-4 h-4" />;
    case 'auto': return <ImageIcon className="w-4 h-4" />;
    default: return <Square className="w-4 h-4" />;
  }
};

export default ControlPanel;