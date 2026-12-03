// Runs the heavy image work in a Web Worker so the UI never freezes.
// Falls back to the main thread when workers / OffscreenCanvas aren't available.
import { ExportRequest, exportImage, prepareImage, PreparedImage } from './pipeline';

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let workerReady: Promise<boolean> | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();

const call = <T>(type: string, payload?: unknown): Promise<T> =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, type, payload });
  });

const ensureWorker = (): Promise<boolean> => {
  if (workerReady) return workerReady;
  workerReady = (async () => {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return false;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result);
        else p.reject(new Error(e.data.error));
      };
      worker.onerror = () => {
        for (const p of pending.values()) p.reject(new Error('Worker crashed'));
        pending.clear();
      };
      await Promise.race([
        call('ping'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
      ]);
      return true;
    } catch {
      worker?.terminate();
      worker = null;
      return false;
    }
  })();
  return workerReady;
};

/** Converts formats createImageBitmap can't decode (e.g. SVG) to PNG via an <img>. */
const rasterizeWithImgElement = async (blob: Blob): Promise<Blob> => {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1024;
    canvas.height = img.naturalHeight || 768;
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to decode image'))), 'image/png')
    );
  } finally {
    URL.revokeObjectURL(url);
  }
};

const run = async <T>(type: 'prepare' | 'export', payload: any, local: (p: any) => Promise<T>): Promise<T> => {
  if (await ensureWorker()) {
    try {
      return await call<T>(type, payload);
    } catch (err) {
      console.warn(`Worker ${type} failed, retrying on main thread`, err);
    }
  }
  return local(payload);
};

export interface LoadedImage extends PreparedImage {
  blob: Blob; // possibly re-encoded (e.g. SVG → PNG)
}

export const loadImage = async (file: Blob): Promise<LoadedImage> => {
  try {
    return { blob: file, ...(await run('prepare', file, prepareImage)) };
  } catch {
    const png = await rasterizeWithImgElement(file);
    return { blob: png, ...(await run('prepare', png, prepareImage)) };
  }
};

export const renderExport = (req: ExportRequest): Promise<Blob> => run('export', req, exportImage);

// Start the worker early so the first upload doesn't pay for it.
export const warmUp = () => { void ensureWorker(); };
