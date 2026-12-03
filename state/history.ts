import { useCallback, useRef, useState } from 'react';

interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

const LIMIT = 100;
const COALESCE_MS = 600;

/**
 * Undo/redo state. Updates sharing a `coalesceKey` within a short window
 * (e.g. dragging a slider) collapse into a single undo step.
 */
export function useHistory<T>(initial: T | (() => T)) {
  const [h, setH] = useState<History<T>>(() => ({
    past: [],
    present: typeof initial === 'function' ? (initial as () => T)() : initial,
    future: [],
  }));
  const last = useRef({ key: '', time: 0 });

  const update = useCallback((fn: (prev: T) => T, coalesceKey?: string) => {
    const now = Date.now();
    const merge = !!coalesceKey && coalesceKey === last.current.key && now - last.current.time < COALESCE_MS;
    last.current = { key: coalesceKey ?? '', time: now };
    setH((prev) => {
      const next = fn(prev.present);
      if (Object.is(next, prev.present)) return prev;
      return {
        past: merge ? prev.past : [...prev.past, prev.present].slice(-LIMIT),
        present: next,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    last.current = { key: '', time: 0 };
    setH((prev) => (prev.past.length
      ? { past: prev.past.slice(0, -1), present: prev.past[prev.past.length - 1], future: [prev.present, ...prev.future] }
      : prev));
  }, []);

  const redo = useCallback(() => {
    last.current = { key: '', time: 0 };
    setH((prev) => (prev.future.length
      ? { past: [...prev.past, prev.present], present: prev.future[0], future: prev.future.slice(1) }
      : prev));
  }, []);

  return { state: h.present, update, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
