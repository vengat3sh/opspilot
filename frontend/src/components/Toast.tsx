import { useState, useEffect } from "react";
import { X, Check, Info, AlertCircle } from "lucide-react";

interface Toast {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error" | "info";
  action?: {
    label: string;
    onClick: () => void;
  };
}

const TOAST_LIMIT = 1;
const TOAST_REMOVE_DELAY = 60000;

export function useAppToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  function toast(to: Omit<Toast, "id">) {
    const id = Math.random().toString(36).substr(2, 9);
    const newToast: Toast = { id, ...to };
    setToasts(prev => {
      if (prev.length >= TOAST_LIMIT) return prev.slice(1).concat(newToast);
      return prev.concat(newToast);
    });
    useEffect(() => {
      const timer = setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), TOAST_REMOVE_DELAY);
      return () => clearTimeout(timer);
    }, [id]);
    return { id, dismiss: () => setToasts(prev => prev.filter(t => t.id !== id)) };
  }

  function dismiss(id: string) {
    setToasts(prev => prev.filter(t => t.id !== id));
  }

  return { toast, toasts, dismiss };
}

export function ToastComponent({ toast }: { toast: ReturnType<typeof useAppToast> }) {
  return (
    <div className="toast-container">
      {toast?.toasts?.map((t) => (
        <div
          key={t.id}
          className={`toast toast-${t.variant}`}
          role="alert"
          aria-live="polite"
        >
          <div className="toast-content">
            <span className="toast-icon">
              {t.variant === "success" ? <Check /> : t.variant === "error" ? <AlertCircle /> : t.variant === "info" ? <Info /> : null}
            </span>
            <div className="toast-text">
              <strong>{t.title}</strong>
              {t.description && <p>{t.description}</p>}
            </div>
            {t.action && (
              <button className="toast-action" onClick={t.action.onClick}>
                {t.action.label}
              </button>
            )}
          </div>
          <button
            type="button"
            className="toast-close"
            onClick={() => toast.dismiss(t.id)}
            aria-label="Close toast"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
}