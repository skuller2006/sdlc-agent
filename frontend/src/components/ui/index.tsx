import React from 'react';
import { clsx } from 'clsx';

// ============================================================
// Button
// ============================================================
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...props }: ButtonProps) {
  const variantClass = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    ghost: 'btn-ghost',
    danger: 'btn-danger',
    success: 'btn-success',
  }[variant];

  const sizeClass = {
    sm: 'btn-sm',
    md: '',
    lg: 'btn-lg',
  }[size];

  return (
    <button
      className={clsx('btn', variantClass, sizeClass, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}

// ============================================================
// Card
// ============================================================
interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  glass?: boolean;
}

export function Card({ children, className, hover, glass }: CardProps) {
  return (
    <div className={clsx(glass ? 'card-glass' : hover ? 'card-hover' : 'card', className)}>
      {children}
    </div>
  );
}

// ============================================================
// Input
// ============================================================
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="label">{label}</label>}
      <input id={id} className={clsx('input', error && 'border-red-500/50 focus:ring-red-500/30', className)} {...props} />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

// ============================================================
// Textarea
// ============================================================
interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className, id, ...props }: TextareaProps) {
  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="label">{label}</label>}
      <textarea id={id} className={clsx('textarea', error && 'border-red-500/50', className)} {...props} />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'draft' | 'approved' | 'pending' | 'failed' | 'processing' | 'changes' | 'outdated' | 'mock' | 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}

export function Badge({ children, variant = 'draft', className }: BadgeProps) {
  const variantClass = {
    draft: 'badge-draft',
    approved: 'badge-approved',
    pending: 'badge-pending',
    failed: 'badge-failed',
    processing: 'badge-processing',
    changes: 'badge-changes',
    outdated: 'badge-outdated',
    mock: 'badge-mock',
    primary: 'bg-primary-950/80 text-primary-300 border border-primary-800/60 text-xs px-2.5 py-0.5 rounded-full font-medium',
    success: 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 text-xs px-2.5 py-0.5 rounded-full font-medium',
    warning: 'bg-amber-950/80 text-amber-300 border border-amber-800/60 text-xs px-2.5 py-0.5 rounded-full font-medium',
    danger: 'bg-rose-950/80 text-rose-300 border border-rose-800/60 text-xs px-2.5 py-0.5 rounded-full font-medium',
  }[variant] || 'badge-draft';

  return (
    <span className={clsx(variantClass, className)}>
      {children}
    </span>
  );
}

// ============================================================
// Spinner
// ============================================================
export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizeClass = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-10 w-10' }[size];
  return (
    <svg
      className={clsx('animate-spin text-primary-400', sizeClass, className)}
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

// ============================================================
// Empty State
// ============================================================
export function EmptyState({ title, description, icon }: { title: string; description?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {icon && <div className="text-surface-600 mb-4">{icon}</div>}
      <h3 className="text-lg font-medium text-surface-300 mb-2">{title}</h3>
      {description && <p className="text-sm text-surface-500 max-w-sm">{description}</p>}
    </div>
  );
}

// ============================================================
// Alert
// ============================================================
interface AlertProps {
  type: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function Alert({ type, title, children, className }: AlertProps) {
  const styles = {
    info:    'bg-blue-900/30 border-blue-700/50 text-blue-300',
    success: 'bg-emerald-900/30 border-emerald-700/50 text-emerald-300',
    warning: 'bg-amber-900/30 border-amber-700/50 text-amber-300',
    error:   'bg-red-900/30 border-red-700/50 text-red-300',
  }[type];
  return (
    <div className={clsx('border rounded-lg px-4 py-3 text-sm', styles, className)}>
      {title && <p className="font-medium mb-1">{title}</p>}
      {children}
    </div>
  );
}

// ============================================================
// Modal
// ============================================================
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}

export function Modal({ open, onClose, title, children, className }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={clsx('relative card max-w-lg w-full animate-slide-up', className)}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-surface-100">{title}</h3>
          <button onClick={onClose} className="btn-ghost p-1 rounded">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ============================================================
// Section Header
// ============================================================
export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-50">{title}</h2>
        {description && <p className="text-surface-400 mt-1 text-sm">{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

// ============================================================
// Skeleton loaders
// ============================================================
export function SkeletonCard() {
  return (
    <div className="card space-y-3">
      <div className="skeleton h-5 w-2/3 rounded" />
      <div className="skeleton h-3 w-full rounded" />
      <div className="skeleton h-3 w-4/5 rounded" />
      <div className="skeleton h-3 w-1/2 rounded" />
    </div>
  );
}
