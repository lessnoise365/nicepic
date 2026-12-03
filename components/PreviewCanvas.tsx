import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { Annotation, AnnotationKind, AnnotationSize, FULL_CROP, ImageCrop, ImageItem, Style } from '../types';
import { Translation } from '../utils/translations';
import { getContext } from '../engine/canvas';
import { annotationStroke, Layout } from '../engine/layout';
import { annotationRect, layoutFor, render, RenderInput, toDesign } from '../engine/render';
import { FOCUS_RING } from './ui';

export type Tool = 'select' | 'crop' | AnnotationKind;

interface PreviewCanvasProps {
  style: Style;
  image: ImageItem | null;
  annotations: Annotation[];
  selectedId: string | null;
  tool: Tool;
  crop: ImageCrop;
  cropDraft: ImageCrop | null;
  onCropDraft: (c: ImageCrop) => void;
  onCropCommit: () => void;
  toolColor: string;
  toolSize: AnnotationSize;
  onAnnotationsChange: (next: Annotation[]) => void;
  onSelect: (id: string | null) => void;
  onFiles: (files: File[]) => void;
  onPickFile: () => void;
  isProcessing: boolean;
  t: Translation;
}

const VIEWPORT_MARGIN = 40;
const HIT_TOLERANCE_PX = 8;
const MIN_CROP_PX = 16;

type Edges = { l: boolean; r: boolean; t: boolean; b: boolean };
const EDGE_CURSORS: Record<string, string> = {
  l: 'ew-resize', r: 'ew-resize', t: 'ns-resize', b: 'ns-resize',
  lt: 'nwse-resize', rb: 'nwse-resize', rt: 'nesw-resize', lb: 'nesw-resize',
};
const edgeKey = (e: Edges) => `${e.l ? 'l' : ''}${e.r ? 'r' : ''}${e.t ? 't' : ''}${e.b ? 'b' : ''}`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Drag =
  | { mode: 'draw'; draft: Annotation }
  | { mode: 'move'; id: string; start: { nx: number; ny: number }; orig: Annotation; current: Annotation }
  | { mode: 'handle'; id: string; end: 1 | 2; current: Annotation }
  | { mode: 'crop'; kind: 'move' | 'resize' | 'new'; edges: Edges; start: { nx: number; ny: number }; orig: ImageCrop };

const newId = () => Math.random().toString(36).slice(2, 10);

const distToSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  style, image, annotations, selectedId, tool, crop, cropDraft, onCropDraft, onCropCommit, toolColor, toolSize,
  onAnnotationsChange, onSelect, onFiles, onPickFile, isProcessing, t,
}) => {
  const cropping = tool === 'crop' && !!cropDraft;
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [dpr, setDpr] = useState(() => window.devicePixelRatio || 1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hoverCursor, setHoverCursor] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      setViewport({ width: el.clientWidth, height: el.clientHeight });
      setDpr(window.devicePixelRatio || 1);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // While cropping, show the whole screenshot so the box can be expanded again.
  const renderImage = useMemo(() => (image ? {
    source: image.preview, width: image.width, height: image.height, palette: image.palette,
    crop: cropping ? FULL_CROP : crop,
  } : null), [image, crop, cropping]);

  const L: Layout = useMemo(() => layoutFor({ style, image: renderImage }), [style, renderImage]);

  const fitScale = viewport.width
    ? Math.max(0.01, Math.min((viewport.width - VIEWPORT_MARGIN) / L.width, (viewport.height - VIEWPORT_MARGIN) / L.height, 1))
    : 0;
  const displayW = Math.round(L.width * fitScale);
  const displayH = Math.round(L.height * fitScale);

  // Annotations as currently shown, including an in-progress drag.
  const shownAnnotations = useMemo(() => {
    if (!drag || drag.mode === 'crop') return annotations;
    if (drag.mode === 'draw') return [...annotations, drag.draft];
    return annotations.map((a) => (a.id === drag.id ? drag.current : a));
  }, [annotations, drag]);

  // Draw with the shared renderer, at most once per frame.
  const frame = useRef(0);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !displayW) return;
    const input: RenderInput = { style, image: renderImage, annotations: shownAnnotations };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const w = Math.round(displayW * dpr);
      const h = Math.round(displayH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = getContext(canvas);
      ctx.clearRect(0, 0, w, h);
      render(ctx, input, {
        scale: w / L.width,
        selectedId: drag?.mode === 'draw' || cropping ? null : selectedId,
        cropOverlay: cropping ? cropDraft : null,
      });
    });
    return () => cancelAnimationFrame(frame.current);
  }, [style, renderImage, shownAnnotations, selectedId, displayW, displayH, dpr, L.width, drag, cropping, cropDraft]);

  /* ---------- Pointer interaction ---------- */

  const toDesign2 = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * L.width, y: ((e.clientY - r.top) / r.height) * L.height };
  };
  const toNorm = (p: { x: number; y: number }) => ({
    nx: (p.x - L.content.x) / L.content.width,
    ny: (p.y - L.content.y) / L.content.height,
  });

  /** Which crop-box edges (if any) are under the pointer. */
  const cropEdgesAt = (nx: number, ny: number, c: ImageCrop): Edges => {
    const tx = HIT_TOLERANCE_PX / (fitScale * L.content.width);
    const ty = HIT_TOLERANCE_PX / (fitScale * L.content.height);
    const inX = nx >= c.x - tx && nx <= c.x + c.w + tx;
    const inY = ny >= c.y - ty && ny <= c.y + c.h + ty;
    return {
      l: inY && Math.abs(nx - c.x) < tx,
      r: inY && Math.abs(nx - (c.x + c.w)) < tx,
      t: inX && Math.abs(ny - c.y) < ty,
      b: inX && Math.abs(ny - (c.y + c.h)) < ty,
    };
  };

  const updateCrop = (d: Extract<Drag, { mode: 'crop' }>, nx: number, ny: number) => {
    const minW = Math.min(1, MIN_CROP_PX / (fitScale * L.content.width));
    const minH = Math.min(1, MIN_CROP_PX / (fitScale * L.content.height));
    const o = d.orig;
    if (d.kind === 'move') {
      onCropDraft({
        ...o,
        x: clamp(o.x + nx - d.start.nx, 0, 1 - o.w),
        y: clamp(o.y + ny - d.start.ny, 0, 1 - o.h),
      });
    } else if (d.kind === 'new') {
      const x1 = clamp(Math.min(d.start.nx, nx), 0, 1), x2 = clamp(Math.max(d.start.nx, nx), 0, 1);
      const y1 = clamp(Math.min(d.start.ny, ny), 0, 1), y2 = clamp(Math.max(d.start.ny, ny), 0, 1);
      onCropDraft({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    } else {
      let x1 = o.x, x2 = o.x + o.w, y1 = o.y, y2 = o.y + o.h;
      if (d.edges.l) x1 = clamp(nx, 0, x2 - minW);
      if (d.edges.r) x2 = clamp(nx, x1 + minW, 1);
      if (d.edges.t) y1 = clamp(ny, 0, y2 - minH);
      if (d.edges.b) y2 = clamp(ny, y1 + minH, 1);
      onCropDraft({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    }
  };

  const hitTest = (p: { x: number; y: number }): { a: Annotation; end?: 1 | 2 } | null => {
    const tol = HIT_TOLERANCE_PX / fitScale;
    for (let i = annotations.length - 1; i >= 0; i--) {
      const a = annotations[i];
      if (a.kind === 'arrow') {
        const p1 = toDesign(L, a.x1, a.y1);
        const p2 = toDesign(L, a.x2, a.y2);
        if (a.id === selectedId) {
          if (Math.hypot(p.x - p1.x, p.y - p1.y) < tol * 1.5) return { a, end: 1 };
          if (Math.hypot(p.x - p2.x, p.y - p2.y) < tol * 1.5) return { a, end: 2 };
        }
        if (distToSegment(p.x, p.y, p1.x, p1.y, p2.x, p2.y) < Math.max(tol, annotationStroke(a.size, L.minDim))) return { a };
      } else {
        const r = annotationRect(a, L);
        if (p.x >= r.x - tol && p.x <= r.x + r.width + tol && p.y >= r.y - tol && p.y <= r.y + r.height + tol) return { a };
      }
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!image || e.button !== 0) return;
    const p = toDesign2(e);
    const { nx, ny } = toNorm(p);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (cropping) {
      const c = cropDraft!;
      const edges = cropEdgesAt(nx, ny, c);
      const inside = nx > c.x && nx < c.x + c.w && ny > c.y && ny < c.y + c.h;
      const kind = edgeKey(edges) ? 'resize' : inside ? 'move' : 'new';
      setDrag({ mode: 'crop', kind, edges, start: { nx, ny }, orig: c });
      return;
    }

    if (tool === 'select') {
      const hit = hitTest(p);
      if (!hit) { onSelect(null); return; }
      onSelect(hit.a.id);
      setDrag(hit.end
        ? { mode: 'handle', id: hit.a.id, end: hit.end, current: hit.a }
        : { mode: 'move', id: hit.a.id, start: { nx, ny }, orig: hit.a, current: hit.a });
      return;
    }

    if (tool === 'crop') return;
    onSelect(null);
    setDrag({ mode: 'draw', draft: { id: newId(), kind: tool, x1: nx, y1: ny, x2: nx, y2: ny, color: toolColor, size: toolSize } });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!image) return;
    const p = toDesign2(e);
    let { nx, ny } = toNorm(p);
    if (!drag) {
      if (cropping) {
        const c = cropDraft!;
        const key = edgeKey(cropEdgesAt(nx, ny, c));
        const inside = nx > c.x && nx < c.x + c.w && ny > c.y && ny < c.y + c.h;
        setHoverCursor(EDGE_CURSORS[key] ?? (inside ? 'move' : 'crosshair'));
      } else if (tool === 'select') {
        setHoverCursor(hitTest(p) ? 'move' : null);
      }
      return;
    }
    if (drag.mode === 'crop') {
      updateCrop(drag, nx, ny);
      return;
    }
    if (drag.mode === 'draw') {
      if (e.shiftKey && drag.draft.kind === 'arrow') {
        // Snap arrows to 45° increments.
        const d = drag.draft;
        const dx = (nx - d.x1) * L.content.width, dy = (ny - d.y1) * L.content.height;
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        nx = d.x1 + (Math.cos(ang) * len) / L.content.width;
        ny = d.y1 + (Math.sin(ang) * len) / L.content.height;
      }
      setDrag({ ...drag, draft: { ...drag.draft, x2: nx, y2: ny } });
    } else if (drag.mode === 'move') {
      const dx = nx - drag.start.nx, dy = ny - drag.start.ny;
      const o = drag.orig;
      setDrag({ ...drag, current: { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy } });
    } else {
      setDrag({ ...drag, current: { ...drag.current, ...(drag.end === 1 ? { x1: nx, y1: ny } : { x2: nx, y2: ny }) } });
    }
  };

  const onPointerUp = () => {
    if (!drag) return;
    if (drag.mode === 'crop') {
      // A click (or tiny drag) outside the box shouldn't collapse it.
      const c = cropDraft!;
      if (c.w * L.content.width * fitScale < MIN_CROP_PX || c.h * L.content.height * fitScale < MIN_CROP_PX) onCropDraft(drag.orig);
    } else if (drag.mode === 'draw') {
      const d = drag.draft;
      const sizePx = Math.hypot((d.x2 - d.x1) * L.content.width, (d.y2 - d.y1) * L.content.height) * fitScale;
      if (sizePx > 4) {
        onAnnotationsChange([...annotations, d]);
        onSelect(d.id);
      }
    } else if (drag.current !== annotations.find((a) => a.id === drag.id)) {
      onAnnotationsChange(annotations.map((a) => (a.id === drag.id ? drag.current : a)));
    }
    setDrag(null);
  };

  /* ---------- Drag & drop files ---------- */

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) onFiles(files);
  };

  const cursor = !image
    ? 'default'
    : cropping
      ? (drag?.mode === 'crop' && drag.kind === 'move' ? 'grabbing' : hoverCursor ?? 'crosshair')
      : tool !== 'select'
        ? 'crosshair'
        : drag ? 'grabbing' : hoverCursor ?? 'default';

  return (
    <div
      ref={viewportRef}
      className="flex-1 relative overflow-hidden w-full h-full"
      onDrop={onDrop}
      onDragOver={(e) => { e.preventDefault(); if (!isDragOver) setIsDragOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragOver(false); }}
    >
      <div
        className="absolute inset-0 opacity-[0.07] pointer-events-none"
        style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '24px 24px' }}
      />

      {displayW > 0 && (
        <canvas
          ref={canvasRef}
          data-testid="preview-canvas"
          className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 shadow-2xl ring-1 ring-white/10 touch-none transition-[filter,opacity] duration-300 ${isProcessing ? 'opacity-60 blur-[2px]' : ''}`}
          style={{ width: displayW, height: displayH, cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => setHoverCursor(null)}
          onDoubleClick={() => { if (cropping) onCropCommit(); }}
        />
      )}

      {!image && displayW > 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <button
            type="button"
            onClick={onPickFile}
            className={`pointer-events-auto group/upload border border-dashed rounded-[32px] flex flex-col items-center justify-center cursor-pointer transition-all backdrop-blur-md shadow-lg p-8 ${FOCUS_RING} ${
              isDragOver ? 'bg-white/15 border-white/60 text-white' : 'bg-white/5 border-white/25 text-white/60 hover:bg-white/10 hover:border-white/40 hover:text-white'
            }`}
            style={{ width: Math.min(displayW * 0.8, 520), aspectRatio: '4 / 3' }}
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-white/10 to-transparent shadow-inner border border-white/10 flex items-center justify-center mb-5 transition-all group-hover/upload:scale-110 group-hover/upload:rotate-3">
              <Plus className="w-7 h-7 opacity-70" />
            </div>
            <span className="font-semibold text-xl mb-2 tracking-tight text-center">{t.uploadPromptTitle}</span>
            <span className="text-xs font-medium opacity-60 text-center">{t.uploadPromptDesc}</span>
          </button>
        </div>
      )}

      {image && isDragOver && (
        <div className="absolute inset-3 rounded-2xl border-2 border-dashed border-white/50 bg-white/5 z-30 pointer-events-none flex items-center justify-center">
          <Plus className="w-10 h-10 text-white/80" />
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

export default PreviewCanvas;
