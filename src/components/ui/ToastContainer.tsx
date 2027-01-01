import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { usePaintMixStore } from '../../store/usePaintMixStore';

export function ToastContainer() {
  const { toasts, dismissToast } = usePaintMixStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] no-print" aria-live="polite">
      {toasts.map((t) => {
        const icon =
          t.variant === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : t.variant === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          ) : t.variant === 'warning' ? (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
          );
        const border =
          t.variant === 'success'
            ? 'border-emerald-200 dark:border-emerald-800'
            : t.variant === 'error'
              ? 'border-rose-200 dark:border-rose-800'
              : t.variant === 'warning'
                ? 'border-amber-200 dark:border-amber-800'
                : 'border-brand-200 dark:border-brand-800';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 bg-white dark:bg-slate-900 border ${border} rounded-xl shadow-elevated p-3 text-sm`}
          >
            {icon}
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-900 dark:text-white text-xs">{t.title}</div>
              {t.description && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
