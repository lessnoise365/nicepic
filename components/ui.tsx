import React, { useEffect, useState } from 'react';

export const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const SectionLabel = ({ icon, label, className = 'mb-4', children }: {
  icon?: React.ReactNode;
  label: string;
  className?: string;
  children?: React.ReactNode;
}) => (
  <div className={`flex items-center justify-between ${className}`}>
    <div className="flex items-center gap-2 text-[11px] font-bold text-white/40 uppercase tracking-widest">
      {icon}
      {label}
    </div>
    {children}
  </div>
);

interface SliderProps {
  label: string;
  value: number;
  max: number;
  min?: number;
  suffix?: string;
  icon?: React.ReactNode;
  onChange: (value: number) => void;
}

export const Slider = ({ label, value, max, min = 0, suffix = '', onChange, icon }: SliderProps) => {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-2.5 group">
      <div className="flex justify-between text-xs">
        <span className="text-white/70 font-medium flex items-center gap-1.5">{icon} {label}</span>
        <span className="text-white/50 font-mono text-[10px] bg-white/5 px-2 py-0.5 rounded-md border border-white/5">
          {Math.round(value)}{suffix}
        </span>
      </div>
      <div className="relative h-5 w-full flex items-center cursor-pointer">
        <div className="absolute w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        />
        <div
          className="absolute h-4 w-4 bg-white rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.3)] pointer-events-none transition-transform group-hover:scale-125 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-300 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-black"
          style={{ left: `calc(${pct}% - 8px)` }}
        />
      </div>
    </div>
  );
};

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className="grid gap-1 bg-black/30 p-1 rounded-lg border border-white/10"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`${size === 'sm' ? 'py-1 text-[10px]' : 'py-1.5 text-[11px]'} px-1 rounded-[6px] font-semibold transition-all truncate ${FOCUS_RING} ${
            value === o.value ? 'bg-white/20 text-white shadow-sm' : 'text-white/40 hover:text-white/70'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Swatch = ({ background, active, label, onClick }: {
  background: string;
  active: boolean;
  label: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    aria-pressed={active}
    className={`w-full aspect-square rounded-full shadow-md relative transition-all hover:scale-110 border border-white/10 ${FOCUS_RING} ${
      active ? 'ring-2 ring-white ring-offset-2 ring-offset-black/50 scale-110' : 'opacity-80 hover:opacity-100'
    }`}
    style={{ background }}
  />
);

/** Hex input + native color picker. Only valid #rrggbb values are committed. */
export const ColorField = ({ value, label, onChange }: { value: string; label: string; onChange: (c: string) => void }) => {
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

export const IconButton = ({ title, onClick, disabled, active, children, className = '' }: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={active}
    className={`w-8 h-8 flex items-center justify-center rounded-full transition-all ${FOCUS_RING} ${
      disabled ? 'text-white/20 cursor-not-allowed' : active ? 'bg-white/20 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
    } ${className}`}
  >
    {children}
  </button>
);
