import { AlertCircle } from 'lucide-react';

interface StatusAlertProps {
  variant?: 'error' | 'notice' | 'warning';
  message: string | null;
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<StatusAlertProps['variant']>, string> = {
  error: 'border-rose-200 bg-rose-50 text-rose-800',
  notice: 'border-emerald-200 bg-emerald-50 text-emerald-800 font-medium',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
};

/**
 * Accessible alert/status banner with appropriate ARIA role and live region politeness.
 */
export function StatusAlert({
  variant = 'error',
  message,
  className = '',
}: StatusAlertProps) {
  if (!message) return null;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live="polite"
      className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {variant === 'error' && (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{message}</span>
    </div>
  );
}
