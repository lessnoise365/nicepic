import React, { useCallback, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}

export const useToasts = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const next = useRef(0);
  const show = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = ++next.current;
    setToasts((prev) => [...prev.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 2600);
  }, []);
  return { toasts, show };
};

export const Toasts: React.FC<{ toasts: ToastMessage[] }> = ({ toasts }) => (
  <div className="fixed bottom-6 right-6 z-[100] flex flex-col items-end gap-2 pointer-events-none" role="status" aria-live="polite">
    {toasts.map((x) => (
      <div
        key={x.id}
        className="flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900/90 backdrop-blur-xl border border-white/10 shadow-xl text-sm text-white animate-[toast-in_0.2s_ease-out]"
      >
        {x.kind === 'error'
          ? <AlertCircle className="w-4 h-4 text-red-400" />
          : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
        {x.text}
      </div>
    ))}
  </div>
);
