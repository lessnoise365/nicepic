import { useEffect, useRef } from 'react';

export type ShortcutHandlers = Partial<Record<
  'undo' | 'redo' | 'copy' | 'save' | 'delete' | 'escape' | 'enter' | 'prev' | 'next'
  | 'select' | 'arrow' | 'box' | 'pixelate' | 'blur' | 'crop',
  () => void
>>;

const isEditable = (el: EventTarget | null) => {
  const node = el as HTMLElement | null;
  if (!node) return false;
  if (node.isContentEditable) return true;
  if (node.tagName === 'TEXTAREA' || node.tagName === 'SELECT') return true;
  if (node.tagName === 'INPUT') {
    const type = (node as HTMLInputElement).type;
    return !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes(type);
  }
  return false;
};

const TOOL_KEYS: Record<string, keyof ShortcutHandlers> = { v: 'select', a: 'arrow', r: 'box', p: 'pixelate', b: 'blur', c: 'crop' };

/** Global keyboard shortcuts. Handlers are read from a ref so callers needn't memoize them. */
export const useShortcuts = (handlers: ShortcutHandlers) => {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const h = ref.current;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const run = (name: keyof ShortcutHandlers) => {
        const fn = h[name];
        if (!fn) return;
        e.preventDefault();
        fn();
      };

      if (isEditable(e.target)) {
        if (key === 'escape') (e.target as HTMLElement).blur();
        return;
      }

      if (mod && !e.altKey) {
        if (key === 'z') return run(e.shiftKey ? 'redo' : 'undo');
        if (key === 'y') return run('redo');
        if (key === 's') return run('save');
        if (key === 'c' && !window.getSelection()?.toString()) return run('copy');
        return;
      }
      if (e.altKey) return;
      if (key === 'delete' || key === 'backspace') return run('delete');
      if (key === 'escape') return run('escape');
      if (key === 'enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A') return; // let the focused control handle Enter
        return run('enter');
      }
      if (key === '[') return run('prev');
      if (key === ']') return run('next');
      if (TOOL_KEYS[key] && !e.shiftKey) return run(TOOL_KEYS[key]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
};
