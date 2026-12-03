/// <reference lib="webworker" />
import { exportImage, prepareImage } from './pipeline';

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = async (e: MessageEvent) => {
  const { id, type, payload } = e.data;
  try {
    if (type === 'prepare') {
      const result = await prepareImage(payload);
      self.postMessage({ id, ok: true, result }, [result.preview]);
    } else if (type === 'export') {
      self.postMessage({ id, ok: true, result: await exportImage(payload) });
    } else if (type === 'ping') {
      // Feature check: the worker needs OffscreenCanvas + 2D context.
      new OffscreenCanvas(1, 1).getContext('2d')!.fillRect(0, 0, 1, 1);
      self.postMessage({ id, ok: true, result: true });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
