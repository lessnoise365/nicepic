import { useState, useRef, useEffect, useCallback } from 'react';
import ControlPanel from './components/ControlPanel';
import PreviewArea from './components/PreviewArea';
import { AppState, DEFAULT_STATE } from './types';
import { renderToBlob } from './utils/canvasRenderer';
import { prepareImage } from './utils/imageUtils';
import { translations, Lang, detectLang, saveLang } from './utils/translations';
import { Download, Sparkles, Loader2, RefreshCw } from 'lucide-react';

const stripExtension = (name: string) => name.replace(/\.[^./\\]+$/, '') || 'mockup';

function App() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [isExporting, setIsExporting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lang, setLang] = useState<Lang>(detectLang);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadIdRef = useRef(0);

  const t = translations[lang];

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    saveLang(lang);
  }, [lang]);

  // Release the object URL of the previous image when it is replaced.
  useEffect(() => {
    const src = state.imageSrc;
    return () => {
      if (src?.startsWith('blob:')) URL.revokeObjectURL(src);
    };
  }, [state.imageSrc]);

  const handleStateChange = useCallback((updates: Partial<AppState>) => {
    setState(prev => ({ ...prev, ...updates }));
  }, []);

  const handleUpload = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert(t.invalidFile);
      return;
    }
    const uploadId = ++uploadIdRef.current;
    setIsProcessing(true);
    try {
      const image = await prepareImage(file);
      // Ignore results from an older upload that finished after a newer one.
      if (uploadId !== uploadIdRef.current) {
        URL.revokeObjectURL(image.src);
        return;
      }
      setState(prev => ({
        ...prev,
        imageSrc: image.src,
        imageWidth: image.width,
        imageHeight: image.height,
        imageName: stripExtension(file.name),
      }));
    } catch (err) {
      console.error('Failed to load image', err);
      if (uploadId === uploadIdRef.current) alert(t.loadFailed);
    } finally {
      if (uploadId === uploadIdRef.current) setIsProcessing(false);
    }
  }, [t]);

  const openFilePicker = useCallback(() => fileInputRef.current?.click(), []);

  // Paste an image from the clipboard anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const item = Array.from(e.clipboardData?.items ?? []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        handleUpload(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUpload]);

  const handleDownload = async () => {
    if (!state.imageSrc) return;
    setIsExporting(true);
    try {
      const blob = await renderToBlob(state);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `${state.imageName}-nicepic.png`;
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Export failed', err);
      alert(t.exportFailed);
    } finally {
      setIsExporting(false);
    }
  };

  const canExport = !!state.imageSrc && !isProcessing;

  return (
    <div className="h-[100dvh] w-screen flex flex-col overflow-hidden relative selection:bg-pink-500/30">

      {/* Glass Header */}
      <header className="shrink-0 h-16 flex items-center justify-between px-4 lg:px-6 z-50 mt-4 mx-4 lg:mx-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.1)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-lg tracking-tight text-white/90">
            Nice<span className="text-white/40 font-light">Pic</span>
          </span>
        </div>

        <div className="flex items-center gap-2 lg:gap-4">
          <a
            href="https://x.com/Lessnoise365"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:block text-xs font-medium text-white/40 hover:text-white transition-colors mr-2"
          >
            {t.socialLink}
          </a>

          <button
            onClick={() => setLang(prev => (prev === 'en' ? 'zh' : 'en'))}
            className="w-8 h-8 lg:w-10 lg:h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-all border border-transparent hover:border-white/10 text-[10px] lg:text-xs font-bold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            title={t.switchLang}
            aria-label={t.switchLang}
          >
            {lang === 'en' ? 'CN' : 'EN'}
          </button>

          <button
            onClick={handleDownload}
            disabled={!canExport || isExporting}
            aria-label={t.export}
            className={`flex items-center gap-2 px-3 lg:px-5 py-2 rounded-full font-medium text-xs lg:text-sm transition-all duration-300 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
              !canExport
                ? 'bg-white/5 text-white/40 border-white/5 cursor-not-allowed'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/20 shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_25px_rgba(255,255,255,0.2)] active:scale-95'
            }`}
          >
            {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span className="hidden sm:inline">{isExporting ? t.saving : t.export}</span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative p-4 lg:p-6 gap-4 lg:gap-6">

        {/* Sidebar */}
        <div className="lg:w-80 shrink-0 lg:h-full max-h-[35vh] lg:max-h-none overflow-y-auto custom-scrollbar rounded-3xl shadow-2xl bg-black/20 backdrop-blur-2xl border border-white/10 ring-1 ring-white/5 order-2 lg:order-1">
          <ControlPanel state={state} onChange={handleStateChange} onPickFile={openFilePicker} t={t} />
        </div>

        {/* Preview */}
        <main className="flex-1 relative flex flex-col rounded-3xl overflow-hidden bg-white/5 backdrop-blur-sm border border-white/10 shadow-2xl order-1 lg:order-2 min-h-0">
          <PreviewArea
            state={state}
            onUpload={handleUpload}
            onPickFile={openFilePicker}
            t={t}
            isProcessing={isProcessing}
          />

          {state.imageSrc && (
            <div className="hidden lg:flex absolute bottom-8 left-1/2 -translate-x-1/2 items-center gap-1 bg-black/40 backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.3)] rounded-full px-2 py-2 z-40 transition-all hover:bg-black/60 hover:scale-105">
              <button
                onClick={openFilePicker}
                disabled={isProcessing}
                className="flex items-center gap-2 text-white/70 hover:text-white px-4 lg:px-5 py-2 rounded-full transition-all group whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
                )}
                <span className="text-xs lg:text-sm font-medium">{isProcessing ? t.processing : t.changeImage}</span>
              </button>
            </div>
          )}
        </main>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUpload(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export default App;
