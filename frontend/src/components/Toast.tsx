import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Info, X } from "lucide-react";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error" | "info";
  action?: {
    label: string;
    onClick: () => void;
  };
}

const TOAST_LIMIT = 3;
const TOAST_REMOVE_DELAY = 4500;

export function useAppToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (to: Omit<Toast, "id">) => {
      const id = Math.random().toString(36).slice(2, 11);
      const newToast: Toast = { id, ...to };
      setToasts(prev => (prev.length >= TOAST_LIMIT ? [...prev.slice(1), newToast] : [...prev, newToast]));
      const timer = window.setTimeout(() => dismiss(id), TOAST_REMOVE_DELAY);
      timers.current.set(id, timer);
      return { id, dismiss: () => dismiss(id) };
    },
    [dismiss]
  );

  useEffect(() => () => {
    timers.current.forEach(timer => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  return { toast, toasts, dismiss };
}

export function ToastComponent({ api }: { api: ReturnType<typeof useAppToast> }) {
  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      {api.toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.variant || "default"}`} role="status">
          <div className="toast-icon">
            {t.variant === "success" ? <Check className="w-4 h-4" /> : t.variant === "error" ? <AlertCircle className="w-4 h-4" /> : t.variant === "info" ? <Info className="w-4 h-4" /> : <Info className="w-4 h-4" />}
          </div>
          <div className="toast-body">
            <div className="toast-title">{t.title}</div>
            {t.description && <div className="toast-desc">{t.description}</div>}
            {t.action && (
              <button type="button" className="toast-action" onClick={t.action.onClick}>
                {t.action.label}
              </button>
            )}
          </div>
          <button type="button" className="toast-close" onClick={() => api.dismiss(t.id)} aria-label="Dismiss notification">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}