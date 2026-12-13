import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/**
 * A single toast. `type` drives the colour; `linkLabel`/`linkTo` render an
 * optional navigable action (e.g. "Go to My Bookings" after a booking).
 */
export interface Toast {
  id: string;
  type: 'success' | 'error';
  title: string;
  detail?: string;
  linkLabel?: string;
  linkTo?: string;
}

interface ToastContextValue {
  toasts: Toast[];
  show(toast: Omit<Toast, 'id'>): string;
  dismiss(id: string): void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Hook for showing and dismissing toasts. Must be used within a
 * ToastProvider.
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

/**
 * Provides toast state to the app. Toasts auto-dismiss after 5 seconds; a
 * dismiss button on each toast removes it immediately.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setToasts((ts) => [...ts, { ...toast, id }]);
    return id;
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, show, dismiss }}>
      {children}
    </ToastContext.Provider>
  );
}
