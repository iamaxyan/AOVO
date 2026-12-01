import { createContext, useContext, useCallback, useState, type ReactNode } from 'react';
import type { Toast as ToastType, ToastType as TType } from '../../types';

interface ToastContextType {
  toast: (message: string, type?: TType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastType[]>([]);

  const toast = useCallback((message: string, type: TType = 'info') => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}

      {/* Toast Container */}
      <div className="fixed top-5 right-5 z-[200] flex flex-col gap-2.5 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`
              pointer-events-auto px-5 py-3 rounded-2xl text-sm font-semibold
              bg-surface-900 border shadow-xl animate-toast
              ${t.type === 'success' ? 'border-l-4 border-l-emerald-500 border-surface-700' : ''}
              ${t.type === 'error' ? 'border-l-4 border-l-red-500 border-surface-700' : ''}
              ${t.type === 'info' ? 'border-l-4 border-l-brand-500 border-surface-700' : ''}
              ${t.type === 'warning' ? 'border-l-4 border-l-amber-500 border-surface-700' : ''}
              text-surface-200
            `}
            role="alert"
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
