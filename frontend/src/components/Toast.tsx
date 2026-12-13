import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from './useToast';

/**
 * Toast list: an aria-live="polite" region that announces new toasts.
 * Renders nothing when there are no toasts. Each toast self-dismisses after
 * 5 seconds and can be dismissed immediately via its button.
 */
export function Toast() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="toast-container"
      role="alert"
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-auto"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        return (
          <div
            key={toast.id}
            data-testid={`toast-${toast.type}`}
            className={`flex items-start gap-3 rounded-md border px-4 py-3 shadow-sm ${
              isSuccess
                ? 'border-green-200 bg-green-50 text-green-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <AutoDismiss id={toast.id} />
            <div data-testid="toast-title" className="font-semibold leading-none">
              {toast.title}
            </div>
            {toast.detail && (
              <p data-testid="toast-detail" className="text-sm leading-none mt-1">
                {toast.detail}
              </p>
            )}
            {toast.linkLabel && toast.linkTo && (
              <Link
                data-testid="toast-link"
                to={toast.linkTo}
                className={`mt-2 text-sm underline underline-offset-4 hover:underline ${
                  isSuccess ? 'text-green-700' : 'text-red-700'
                }`}
              >
                {toast.linkLabel}
              </Link>
            )}
            <button
              data-testid={`toast-dismiss-${toast.id}`}
              aria-label="Dismiss toast"
              onClick={() => dismiss(toast.id)}
              className="ml-auto text-slate-400 hover:text-slate-700"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Dismisses the toast with the given id 5 seconds after mounting. */
export function AutoDismiss({ id }: { id: string }) {
  const { dismiss } = useToast();
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), 5_000);
    return () => clearTimeout(timer);
  }, [id, dismiss]);
  return null;
}
