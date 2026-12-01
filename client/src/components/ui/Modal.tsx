import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  description?: string;
  icon?: ReactNode;
  iconVariant?: 'primary' | 'danger' | 'warning';
  maxWidth?: string;
}

export function Modal({
  open,
  onClose,
  children,
  title,
  description,
  icon,
  iconVariant = 'primary',
  maxWidth = 'max-w-md',
}: ModalProps) {
  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  const iconColors = iconVariant === 'danger'
    ? 'bg-red-50 text-red-600 border border-red-200'
    : iconVariant === 'warning'
    ? 'bg-amber-50 text-amber-600 border border-amber-200'
    : 'bg-emerald-50 text-emerald-600 border border-emerald-200';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div
        className={`relative ${maxWidth} w-full bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 sm:p-7 animate-scale-in text-slate-900`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
      >
        {/* Header */}
        {(title || icon) && (
          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              {icon && (
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconColors}`}>
                  {icon}
                </div>
              )}
              <div>
                {title && (
                  <h3 id="modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                    {title}
                  </h3>
                )}
                {description && (
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{description}</p>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 transition-colors p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Close modal"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        {/* Content */}
        {children}
      </div>
    </div>
  );
}
