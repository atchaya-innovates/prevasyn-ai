'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ---------- Button ----------
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-teal-500 text-navy-950 font-semibold hover:bg-teal-400 active:bg-teal-600 shadow-sm shadow-teal-500/20',
      secondary:
        'bg-navy-700 text-slate-100 hover:bg-navy-600 border border-slate-700/80',
      outline:
        'border border-slate-700 bg-transparent text-slate-200 hover:bg-navy-800 hover:border-teal-500/40',
      ghost: 'bg-transparent text-slate-300 hover:bg-navy-800/80 hover:text-white',
      danger:
        'bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg',
      md: 'h-10 px-4 text-sm rounded-lg',
      lg: 'h-11 px-5 text-sm rounded-xl',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 transition-colors duration-200 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

// ---------- Badge ----------
export type BadgeTone = 'critical' | 'high' | 'moderate' | 'low' | 'info' | 'neutral';

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  const tones: Record<BadgeTone, string> = {
    critical: 'bg-rose-500/15 text-rose-200 border-rose-500/35',
    high: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
    moderate: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/35',
    low: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35',
    info: 'bg-teal-500/15 text-teal-200 border-teal-500/35',
    neutral: 'bg-slate-700/50 text-slate-200 border-slate-600/50',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

// ---------- Card ----------
export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn('panel-surface rounded-2xl p-5', className)}>{children}</div>;
}

// ---------- Input & Select ----------
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-10 w-full rounded-lg border border-slate-700/80 bg-navy-950/80 px-3 text-sm text-slate-100 placeholder:text-slate-400 transition-colors focus:border-teal-400 focus:outline-none',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'h-10 w-full rounded-lg border border-slate-700/80 bg-navy-950/90 px-3 text-sm text-slate-100 transition-colors focus:border-teal-400 focus:outline-none',
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

// ---------- Accessible Modal ----------
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/80 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="panel-surface relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-white">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-slate-300">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- Toast System ----------
interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

const ToastContext = createContext<{
  notify: (msg: Omit<ToastMessage, 'id'>) => void;
}>({ notify: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((msg: Omit<ToastMessage, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { ...msg, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'panel-surface animate-fade-in flex items-start gap-3 rounded-xl border p-3.5 text-sm shadow-xl',
              t.tone === 'success' && 'border-emerald-500/40',
              t.tone === 'error' && 'border-rose-500/40',
              t.tone === 'info' && 'border-cyan-500/40'
            )}
          >
            {t.tone === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />}
            {t.tone === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />}
            {t.tone === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />}
            <div className="flex-1">
              <p className="font-medium text-white">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-slate-300">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ---------- Loading Skeleton & Empty State ----------
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('rounded-xl bg-navy-800/70', className)} />;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
      <p className="text-base font-semibold text-white">{title}</p>
      <p className="mt-1.5 max-w-md text-sm text-slate-300">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
