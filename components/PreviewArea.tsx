import React, { useRef, useEffect, useState, useMemo } from 'react';
import { AppState } from '../types';
import { Plus, Loader2 } from 'lucide-react';
import { Translation } from '../utils/translations';
import {
  computeFrameLayout,
  getCanvasSize,
  getNoiseTileUrl,
  GLASS_SHINE_STOPS,
  NOISE_TILE_SIZE,
  SHADOW_COLOR,
  STACK_LAYERS,
} from '../utils/layout';

interface PreviewAreaProps {
  state: AppState;
  onUpload: (file: File) => void;
  onPickFile: () => void;
  t: Translation;
  isProcessing?: boolean;
}

const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
const FRAME_TRANSITION = `width 0.2s ${EASE}, height 0.2s ${EASE}, border-radius 0.2s ${EASE}, box-shadow 0.2s ${EASE}`;
const VIEWPORT_MARGIN = 32;

const glassShine = `linear-gradient(to bottom, ${GLASS_SHINE_STOPS.map(([s, c]) => `${c} ${s * 100}%`).join(', ')})`;

const PreviewArea: React.FC<PreviewAreaProps> = ({ state, onUpload, onPickFile, t, isProcessing = false }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Track the available area; the preview is just the design space scaled to fit it.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewport({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const size = useMemo(
    () => getCanvasSize(state),
    [state.aspectRatio, state.imageWidth, state.imageHeight]
  );

  const fitScale = viewport.width
    ? Math.max(0.01, Math.min((viewport.width - VIEWPORT_MARGIN) / size.width, (viewport.height - VIEWPORT_MARGIN) / size.height, 0.95))
    : 0;

  const frame = useMemo(() => computeFrameLayout(state, size), [state, size]);

  const backgroundStyle = useMemo<React.CSSProperties>(() => (
    state.bgType === 'solid'
      ? { backgroundColor: state.bgColor }
      : { backgroundImage: `linear-gradient(${state.gradientAngle}deg, ${state.gradientStart}, ${state.gradientEnd})` }
  ), [state.bgType, state.bgColor, state.gradientAngle, state.gradientStart, state.gradientEnd]);

  const noiseUrl = useMemo(() => getNoiseTileUrl(), []);

  // All frame elements are centered so they stay put while the canvas animates.
  const centered = (w: number, h: number, dx = 0, dy = 0): React.CSSProperties => ({
    position: 'absolute',
    left: `calc(50% + ${dx}px)`,
    top: `calc(50% + ${dy}px)`,
    width: w,
    height: h,
    transform: 'translate(-50%, -50%)',
    borderRadius: frame.radius,
    transition: FRAME_TRANSITION,
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  };

  return (
    <div
      ref={viewportRef}
      className="flex-1 relative overflow-hidden w-full h-full"
      onDrop={handleDrop}
      onDragOver={(e) => { e.preventDefault(); if (!isDragging) setIsDragging(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setIsDragging(false); }}
    >
      {/* Dot grid */}
      <div
        className="absolute inset-0 opacity-[0.07] pointer-events-none"
        style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '24px 24px' }}
      />

      <div
        style={{
          width: size.width,
          height: size.height,
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: `translate(-50%, -50%) scale(${fitScale})`,
          transition: `width 0.3s ${EASE}, height 0.3s ${EASE}, transform 0.3s ${EASE}`,
          ...backgroundStyle,
        }}
        className="shadow-2xl overflow-hidden ring-1 ring-white/10"
      >
        {state.noiseOpacity > 0 && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-overlay"
            style={{
              backgroundImage: `url(${noiseUrl})`,
              backgroundSize: `${NOISE_TILE_SIZE * frame.noiseScale}px`,
              opacity: state.noiseOpacity,
            }}
          />
        )}

        {state.imageSrc ? (
          <div className={`absolute inset-0 transition-[opacity,filter] duration-300 ${isProcessing ? 'opacity-50 blur-sm' : ''}`}>
            {state.frameStyle === 'stack' && STACK_LAYERS.map(({ step, color }) => {
              const o = frame.stackOffset * step;
              return (
                <div
                  key={step}
                  style={{ ...centered(frame.width - o * 2, frame.height, 0, o), backgroundColor: color }}
                />
              );
            })}

            <img
              src={state.imageSrc}
              alt="Preview"
              draggable={false}
              style={{
                ...centered(frame.width, frame.height),
                objectFit: 'fill',
                boxShadow: state.shadow > 0 ? `0 ${frame.shadowOffsetY}px ${frame.shadowBlur}px ${SHADOW_COLOR}` : 'none',
              }}
            />

            {state.frameStyle === 'glass' && (
              <div
                className="pointer-events-none"
                style={{
                  ...centered(frame.width, frame.height),
                  background: glassShine,
                  boxShadow: `inset 0 0 0 ${frame.glassBorder}px rgba(255,255,255,0.4)`,
                }}
              />
            )}
          </div>
        ) : null}
      </div>

      {!state.imageSrc && fitScale > 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <div className="pointer-events-auto">
            <button
              type="button"
              onClick={onPickFile}
              className={`group/upload relative border border-dashed rounded-[40px] aspect-[4/3] flex flex-col items-center justify-center cursor-pointer transition-all backdrop-blur-md shadow-lg p-6 lg:p-12 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 ${
                isDragging ? 'bg-white/15 border-white/60 text-white' : 'bg-white/5 border-white/20 text-white/50 hover:bg-white/10 hover:border-white/40 hover:text-white'
              }`}
              style={{ width: Math.min(size.width * fitScale * 0.8, 560) }}
            >
              <div className="w-16 h-16 lg:w-20 lg:h-20 rounded-2xl bg-gradient-to-tr from-white/10 to-transparent shadow-inner border border-white/10 flex items-center justify-center mb-4 lg:mb-6 transition-all group-hover/upload:scale-110 group-hover/upload:rotate-3">
                <Plus className="w-6 h-6 lg:w-8 lg:h-8 opacity-70" />
              </div>
              <span className="font-semibold text-xl lg:text-2xl mb-2 tracking-tight text-center">{t.uploadPromptTitle}</span>
              <span className="text-xs lg:text-sm font-medium opacity-50 text-center">{t.uploadPromptDesc}</span>
            </button>
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-30 pointer-events-none">
          <Loader2 className="w-10 h-10 text-white animate-spin drop-shadow-md" />
          <p className="mt-2 text-white font-medium drop-shadow-md text-sm">{t.processing}</p>
        </div>
      )}
    </div>
  );
};

export default PreviewArea;
