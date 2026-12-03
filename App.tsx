import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { zipSync } from 'fflate';
import { Download, Sparkles, Loader2, Copy, Undo2, Redo2, Keyboard } from 'lucide-react';
import ControlPanel from './components/ControlPanel';
import PreviewCanvas, { Tool } from './components/PreviewCanvas';
import AnnotationToolbar, { ANNOTATION_COLORS } from './components/AnnotationToolbar';
import Thumbnails from './components/Thumbnails';
import { Toasts, useToasts } from './components/Toast';
import { FOCUS_RING, IconButton } from './components/ui';
import { Annotation, AnnotationSize, ExportSettings, FULL_CROP, ImageCrop, ImageItem, MAX_IMAGES, Style } from './types';
import { useHistory } from './state/history';
import {
  applyPreset, BUILT_IN_PRESETS, loadExportSettings, loadStyle, loadUserPresets, Preset, saveExportSettings,
  saveStyle, saveUserPresets, styleShareUrl,
} from './state/persist';
import { loadImage, renderExport, warmUp } from './engine/client';
import { useShortcuts } from './hooks/useShortcuts';
import { translations, Lang, detectLang, saveLang } from './utils/translations';

interface Doc {
  style: Style;
  annotations: Record<string, Annotation[]>; // by image id
  crops: Record<string, ImageCrop>; // by image id; absent = uncropped
}

const EMPTY: Annotation[] = [];
const uid = () => Math.random().toString(36).slice(2, 10);
const stripExtension = (name: string) => name.replace(/\.[^./\\]+$/, '') || 'screenshot';
const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(f.name);

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const makeThumb = (bitmap: ImageBitmap): string => {
  const s = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * s));
  c.height = Math.max(1, Math.round(bitmap.height * s));
  c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
};

function App() {
  const { state: doc, update, undo, redo, canUndo, canRedo } = useHistory<Doc>(() => ({ style: loadStyle(), annotations: {}, crops: {} }));
  const { style } = doc;
  const [images, setImages] = useState<ImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(loadExportSettings);
  const [userPresets, setUserPresets] = useState<Preset[]>(loadUserPresets);
  const [lang, setLang] = useState<Lang>(detectLang);
  const [processing, setProcessing] = useState(0);
  const [exporting, setExporting] = useState<null | 'single' | 'all' | 'copy'>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [toolColor, setToolColor] = useState(ANNOTATION_COLORS[0]);
  const [toolSize, setToolSize] = useState<AnnotationSize>('m');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cropDraft, setCropDraft] = useState<ImageCrop | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const { toasts, show: toast } = useToasts();

  const t = translations[lang];
  const active = images.find((i) => i.id === activeId) ?? null;
  const annotations = (activeId && doc.annotations[activeId]) || EMPTY;
  const selected = annotations.find((a) => a.id === selectedId) ?? null;
  const crop = (activeId && doc.crops[activeId]) || FULL_CROP;

  useEffect(warmUp, []);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    saveLang(lang);
  }, [lang]);
  useEffect(() => {
    const id = setTimeout(() => saveStyle(style), 300);
    return () => clearTimeout(id);
  }, [style]);
  useEffect(() => saveExportSettings(exportSettings), [exportSettings]);
  useEffect(() => saveUserPresets(userPresets), [userPresets]);
  useEffect(() => {
    setSelectedId(null);
    setCropDraft(null);
    setTool((tl) => (tl === 'crop' ? 'select' : tl));
  }, [activeId]);

  /* ---------- Style & annotations ---------- */

  const setStyle = useCallback((updates: Partial<Style>, coalesceKey?: string) => {
    update((d) => ({ ...d, style: { ...d.style, ...updates } }), coalesceKey);
  }, [update]);

  const setAnnotations = useCallback((next: Annotation[]) => {
    if (!activeId) return;
    update((d) => ({ ...d, annotations: { ...d.annotations, [activeId]: next } }));
  }, [activeId, update]);

  const patchSelected = (patch: Partial<Annotation>) => {
    if (selected) setAnnotations(annotations.map((a) => (a.id === selected.id ? { ...a, ...patch } : a)));
  };

  const deleteSelected = () => {
    if (!selected) return;
    setAnnotations(annotations.filter((a) => a.id !== selected.id));
    setSelectedId(null);
  };

  /* ---------- Crop ---------- */

  const commitCrop = useCallback(() => {
    if (!activeId || !cropDraft) return;
    const c = cropDraft;
    const isFull = c.x <= 0.0005 && c.y <= 0.0005 && c.w >= 0.999 && c.h >= 0.999;
    update((d) => {
      const crops = { ...d.crops };
      if (isFull) delete crops[activeId];
      else crops[activeId] = c;
      return { ...d, crops };
    });
    setCropDraft(null);
    setTool('select');
  }, [activeId, cropDraft, update]);

  const cancelCrop = () => {
    setCropDraft(null);
    setTool('select');
  };

  // Switching to another tool applies a pending crop; picking crop opens the editor.
  const selectTool = (next: Tool) => {
    if (next === tool) return;
    if (tool === 'crop') commitCrop();
    if (next === 'crop') {
      setSelectedId(null);
      setCropDraft(crop);
    }
    setTool(next);
  };

  /* ---------- Images ---------- */

  const addFiles = useCallback(async (files: File[]) => {
    const valid = files.filter(isImageFile);
    if (!valid.length) {
      toast(t.invalidFile, 'error');
      return;
    }
    const room = MAX_IMAGES - imagesRef.current.length;
    if (valid.length > room) toast(t.tooMany.replace('{n}', String(MAX_IMAGES)), 'error');
    const batch = valid.slice(0, Math.max(0, room));

    setProcessing((n) => n + batch.length);
    let first = true;
    for (const file of batch) {
      try {
        const loaded = await loadImage(file);
        const item: ImageItem = {
          id: uid(),
          name: stripExtension(file.name),
          blob: loaded.blob,
          crop: loaded.crop,
          width: loaded.width,
          height: loaded.height,
          preview: loaded.preview,
          thumb: makeThumb(loaded.preview),
          palette: loaded.palette,
        };
        setImages((prev) => [...prev, item]);
        if (first) setActiveId(item.id);
        first = false;
      } catch (err) {
        console.error('Failed to load image', err);
        toast(`${t.loadFailed} (${file.name})`, 'error');
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }, [t, toast]);

  const removeImage = (id: string) => {
    const idx = images.findIndex((i) => i.id === id);
    if (idx < 0) return;
    images[idx].preview.close();
    const next = images.filter((i) => i.id !== id);
    setImages(next);
    if (activeId === id) setActiveId(next[Math.min(idx, next.length - 1)]?.id ?? null);
  };

  const stepImage = (dir: 1 | -1) => {
    if (images.length < 2) return;
    const idx = images.findIndex((i) => i.id === activeId);
    setActiveId(images[(idx + dir + images.length) % images.length].id);
  };

  const openFilePicker = useCallback(() => fileInputRef.current?.click(), []);

  // Paste images from the clipboard anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text'))) return;
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  /* ---------- Output ---------- */

  const exportRequest = (img: ImageItem, settings = exportSettings) => ({
    style,
    blob: img.blob,
    crop: img.crop,
    palette: img.palette,
    annotations: doc.annotations[img.id] ?? [],
    // A crop being edited is exported as shown in the editor box.
    userCrop: (img.id === activeId && cropDraft) || doc.crops[img.id] || FULL_CROP,
    settings,
  });
  const fileName = (img: ImageItem, format = exportSettings.format) =>
    `${img.name}-nicepic.${format === 'jpeg' ? 'jpg' : 'png'}`;

  const handleExport = async () => {
    if (!active || exporting) return;
    setExporting('single');
    try {
      downloadBlob(await renderExport(exportRequest(active)), fileName(active));
      toast(t.exported);
    } catch (err) {
      console.error('Export failed', err);
      toast(t.exportFailed, 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleCopy = async () => {
    if (!active || exporting) return;
    setExporting('copy');
    const settings: ExportSettings = { ...exportSettings, format: 'png' }; // clipboard images must be PNG
    const blobPromise = renderExport(exportRequest(active, settings));
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Clipboard API unavailable');
      // Passing the promise keeps the user gesture alive while rendering (needed by Safari).
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      toast(t.copied);
    } catch (err) {
      console.warn('Clipboard write failed, falling back to download', err);
      try {
        downloadBlob(await blobPromise, fileName(active, 'png'));
        toast(t.copyFailed, 'info');
      } catch {
        toast(t.exportFailed, 'error');
      }
    } finally {
      setExporting(null);
    }
  };

  const handleExportAll = async () => {
    if (images.length < 2 || exporting) return;
    setExporting('all');
    try {
      const files: Record<string, Uint8Array> = {};
      for (const img of images) {
        let name = fileName(img);
        for (let n = 2; files[name]; n++) name = fileName({ ...img, name: `${img.name}-${n}` });
        const blob = await renderExport(exportRequest(img));
        files[name] = new Uint8Array(await blob.arrayBuffer());
      }
      // Images are already compressed; store them without re-compressing.
      downloadBlob(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), 'nicepic.zip');
      toast(t.zipReady);
    } catch (err) {
      console.error('Batch export failed', err);
      toast(t.exportFailed, 'error');
    } finally {
      setExporting(null);
    }
  };

  /* ---------- Presets ---------- */

  const presets = useMemo(() => [...BUILT_IN_PRESETS, ...userPresets], [userPresets]);
  const savePreset = () => {
    const { aspectRatio: _ratio, ...rest } = style;
    setUserPresets((prev) => [...prev, { id: uid(), name: `${t.myPreset} ${prev.length + 1}`, style: rest }]);
    toast(t.savePreset);
  };
  const shareStyle = async () => {
    try {
      await navigator.clipboard.writeText(styleShareUrl(style));
      toast(t.styleLinkCopied);
    } catch {
      window.prompt(t.shareStyle, styleShareUrl(style));
    }
  };

  /* ---------- Shortcuts ---------- */

  useShortcuts({
    undo,
    redo,
    copy: active ? handleCopy : undefined,
    save: active ? handleExport : undefined,
    delete: selected ? deleteSelected : undefined,
    enter: cropDraft ? commitCrop : undefined,
    escape: () => {
      if (showShortcuts) setShowShortcuts(false);
      else if (cropDraft) cancelCrop();
      else if (selectedId) setSelectedId(null);
      else setTool('select');
    },
    prev: () => stepImage(-1),
    next: () => stepImage(1),
    ...(active ? {
      select: () => selectTool('select'),
      arrow: () => selectTool('arrow'),
      box: () => selectTool('box'),
      pixelate: () => selectTool('pixelate'),
      blur: () => selectTool('blur'),
      crop: () => selectTool('crop'),
    } : {}),
  });

  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  const busy = !active || processing > 0 || !!exporting;

  return (
    <div className="h-[100dvh] w-screen flex flex-col overflow-hidden relative selection:bg-pink-500/30">
      <Toasts toasts={toasts} />

      <header className="shrink-0 h-16 flex items-center justify-between px-4 lg:px-6 z-50 mt-4 mx-4 lg:mx-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.1)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-lg tracking-tight text-white/90">
            Nice<span className="text-white/40 font-light">Pic</span>
          </span>
          <div className="hidden sm:flex items-center gap-0.5 ml-4">
            <IconButton title={`${t.undo} (${mod}Z)`} onClick={undo} disabled={!canUndo}><Undo2 className="w-4 h-4" /></IconButton>
            <IconButton title={`${t.redo} (${mod}⇧Z)`} onClick={redo} disabled={!canRedo}><Redo2 className="w-4 h-4" /></IconButton>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:gap-3">
          <a href="https://x.com/Lessnoise365" target="_blank" rel="noopener noreferrer"
            className="hidden md:block text-xs font-medium text-white/40 hover:text-white transition-colors mr-1">
            {t.socialLink}
          </a>

          <div className="relative hidden sm:block">
            <IconButton title={t.shortcuts} onClick={() => setShowShortcuts((v) => !v)} active={showShortcuts}>
              <Keyboard className="w-4 h-4" />
            </IconButton>
            {showShortcuts && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowShortcuts(false)} />
                <div className="absolute right-0 top-11 z-50 w-72 rounded-2xl bg-zinc-900/95 backdrop-blur-xl border border-white/10 shadow-2xl p-4">
                  <div className="text-[11px] font-bold text-white/40 uppercase tracking-widest mb-3">{t.shortcuts}</div>
                  <dl className="space-y-2 text-xs">
                    {t.shortcutList.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <dt className="font-mono text-white/80 whitespace-nowrap">{k}</dt>
                        <dd className="text-white/50 text-right">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setLang((p) => (p === 'en' ? 'zh' : 'en'))}
            className={`w-9 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-all text-[10px] lg:text-xs font-bold ${FOCUS_RING}`}
            title={t.switchLang}
            aria-label={t.switchLang}
          >
            {lang === 'en' ? 'CN' : 'EN'}
          </button>

          <button
            onClick={handleCopy}
            disabled={busy}
            title={`${t.copy} (${mod}C)`}
            aria-label={t.copy}
            className={`flex items-center gap-2 px-3 lg:px-4 py-2 rounded-full font-medium text-xs lg:text-sm transition-all border ${FOCUS_RING} ${
              busy ? 'bg-white/5 text-white/40 border-white/5 cursor-not-allowed' : 'bg-white/10 hover:bg-white/20 text-white border-white/20 active:scale-95'
            }`}
          >
            {exporting === 'copy' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
            <span className="hidden sm:inline">{t.copy}</span>
          </button>

          <button
            onClick={handleExport}
            disabled={busy}
            title={`${t.export} (${mod}S)`}
            aria-label={t.export}
            className={`flex items-center gap-2 px-3 lg:px-5 py-2 rounded-full font-semibold text-xs lg:text-sm transition-all ${FOCUS_RING} ${
              busy ? 'bg-white/10 text-white/40 cursor-not-allowed' : 'bg-white text-black hover:bg-white/90 shadow-[0_0_20px_rgba(255,255,255,0.15)] active:scale-95'
            }`}
          >
            {exporting === 'single' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span className="hidden sm:inline">{exporting === 'single' ? t.saving : t.export}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative p-4 lg:p-6 gap-4 lg:gap-6">
        <div className="lg:w-80 shrink-0 lg:h-full max-h-[35vh] lg:max-h-none overflow-y-auto custom-scrollbar rounded-3xl shadow-2xl bg-black/20 backdrop-blur-2xl border border-white/10 ring-1 ring-white/5 order-2 lg:order-1">
          <ControlPanel
            style={style}
            onStyle={setStyle}
            palette={active?.palette}
            exportSettings={exportSettings}
            onExportSettings={setExportSettings}
            presets={presets}
            onApplyPreset={(p) => update((d) => ({ ...d, style: applyPreset(d.style, p) }))}
            onSavePreset={savePreset}
            onDeletePreset={(id) => setUserPresets((prev) => prev.filter((p) => p.id !== id))}
            onShareStyle={shareStyle}
            onPickFile={openFilePicker}
            t={t}
            lang={lang}
          />
        </div>

        <main className="flex-1 relative flex flex-col rounded-3xl overflow-hidden bg-white/5 backdrop-blur-sm border border-white/10 shadow-2xl order-1 lg:order-2 min-h-0">
          {active && (
            <div className="shrink-0 flex justify-center pt-3 px-3 z-10 overflow-x-auto">
              <AnnotationToolbar
                tool={tool}
                onTool={selectTool}
                color={selected?.kind === 'arrow' || selected?.kind === 'box' ? selected.color : toolColor}
                onColor={(c) => { setToolColor(c); patchSelected({ color: c }); }}
                size={selected?.size ?? toolSize}
                onSize={(s) => { setToolSize(s); patchSelected({ size: s }); }}
                hasSelection={!!selected}
                hasAnnotations={annotations.length > 0}
                onDelete={deleteSelected}
                onClear={() => { setAnnotations([]); setSelectedId(null); }}
                onCropApply={commitCrop}
                onCropCancel={cancelCrop}
                onCropReset={() => setCropDraft(FULL_CROP)}
                t={t}
              />
            </div>
          )}

          <PreviewCanvas
            style={style}
            image={active}
            annotations={annotations}
            selectedId={selectedId}
            tool={tool}
            crop={crop}
            cropDraft={cropDraft}
            onCropDraft={setCropDraft}
            onCropCommit={commitCrop}
            toolColor={toolColor}
            toolSize={toolSize}
            onAnnotationsChange={setAnnotations}
            onSelect={setSelectedId}
            onFiles={addFiles}
            onPickFile={openFilePicker}
            isProcessing={processing > 0}
            t={t}
          />

          {images.length > 0 && (
            <div className="shrink-0 flex justify-center pb-3 px-3 z-10">
              <Thumbnails
                images={images}
                activeId={activeId}
                onSelect={setActiveId}
                onRemove={removeImage}
                onAdd={openFilePicker}
                onExportAll={handleExportAll}
                exportingAll={exporting === 'all'}
                t={t}
              />
            </div>
          )}
        </main>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) addFiles(files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export default App;
