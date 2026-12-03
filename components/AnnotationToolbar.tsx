import React from 'react';
import { MousePointer2, ArrowUpRight, Square, Grid3x3, Droplets, Trash2, Eraser, Crop, Check, X, RotateCcw } from 'lucide-react';
import { AnnotationSize } from '../types';
import { Translation } from '../utils/translations';
import { Tool } from './PreviewCanvas';
import { FOCUS_RING, IconButton } from './ui';

export const ANNOTATION_COLORS = ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#ffffff', '#111111'];

interface Props {
  tool: Tool;
  onTool: (t: Tool) => void;
  color: string;
  onColor: (c: string) => void;
  size: AnnotationSize;
  onSize: (s: AnnotationSize) => void;
  hasSelection: boolean;
  hasAnnotations: boolean;
  onDelete: () => void;
  onClear: () => void;
  onCropApply: () => void;
  onCropCancel: () => void;
  onCropReset: () => void;
  t: Translation;
}

const AnnotationToolbar: React.FC<Props> = ({
  tool, onTool, color, onColor, size, onSize, hasSelection, hasAnnotations, onDelete, onClear,
  onCropApply, onCropCancel, onCropReset, t,
}) => {
  const tools: { id: Tool; icon: React.ReactNode; label: string; key: string }[] = [
    { id: 'select', icon: <MousePointer2 className="w-4 h-4" />, label: t.toolSelect, key: 'V' },
    { id: 'arrow', icon: <ArrowUpRight className="w-4 h-4" />, label: t.toolArrow, key: 'A' },
    { id: 'box', icon: <Square className="w-4 h-4" />, label: t.toolBox, key: 'R' },
    { id: 'pixelate', icon: <Grid3x3 className="w-4 h-4" />, label: t.toolPixelate, key: 'P' },
    { id: 'blur', icon: <Droplets className="w-4 h-4" />, label: t.toolBlur, key: 'B' },
    { id: 'crop', icon: <Crop className="w-4 h-4" />, label: t.toolCrop, key: 'C' },
  ];
  const showColors = tool === 'arrow' || tool === 'box';

  return (
    <div className="flex items-center gap-1 bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.3)] rounded-full px-2 py-1.5">
      {tools.map((x) => (
        <IconButton key={x.id} title={`${x.label} (${x.key})`} active={tool === x.id} onClick={() => onTool(x.id)}>
          {x.icon}
        </IconButton>
      ))}

      <div className="w-px h-5 bg-white/10 mx-1" />

      {tool === 'crop' ? (
        <>
          <span className="hidden md:inline text-[11px] text-white/50 px-2 whitespace-nowrap">{t.cropHint}</span>
          <IconButton title={t.cropReset} onClick={onCropReset}><RotateCcw className="w-4 h-4" /></IconButton>
          <IconButton title={`${t.cropCancel} (Esc)`} onClick={onCropCancel}><X className="w-4 h-4" /></IconButton>
          <button
            type="button"
            onClick={onCropApply}
            title={`${t.cropApply} (Enter)`}
            className={`ml-1 h-8 px-3 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 hover:bg-white/90 ${FOCUS_RING}`}
          >
            <Check className="w-3.5 h-3.5" />
            {t.cropApply}
          </button>
        </>
      ) : (<>
      {showColors && ANNOTATION_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          title={c}
          aria-pressed={color === c}
          onClick={() => onColor(c)}
          className={`w-4 h-4 mx-0.5 rounded-full border border-white/30 transition-transform ${FOCUS_RING} ${color === c ? 'ring-2 ring-white ring-offset-1 ring-offset-black scale-110' : 'hover:scale-110'}`}
          style={{ backgroundColor: c }}
        />
      ))}
      {showColors && <div className="w-px h-5 bg-white/10 mx-1" />}

      {(['s', 'm', 'l'] as AnnotationSize[]).map((s) => (
        <IconButton key={s} title={`${t.strokeSize} ${s.toUpperCase()}`} active={size === s} onClick={() => onSize(s)}>
          <span className="rounded-full bg-current" style={{ width: s === 's' ? 4 : s === 'm' ? 7 : 10, height: s === 's' ? 4 : s === 'm' ? 7 : 10 }} />
        </IconButton>
      ))}

      <div className="w-px h-5 bg-white/10 mx-1" />
      <IconButton title={`${t.deleteAnnotation} (Delete)`} disabled={!hasSelection} onClick={onDelete}>
        <Trash2 className="w-4 h-4" />
      </IconButton>
      <IconButton title={t.clearAnnotations} disabled={!hasAnnotations} onClick={onClear}>
        <Eraser className="w-4 h-4" />
      </IconButton>
      </>)}
    </div>
  );
};

export default AnnotationToolbar;
