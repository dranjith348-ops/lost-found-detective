// Small shadcn/ui-style primitives (Radix-free to keep the bundle light).
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 disabled:pointer-events-none px-4 py-2.5',
  {
    variants: {
      variant: {
        primary: 'bg-brand-600 text-white hover:bg-brand-700',
        navy: 'bg-navy-800 text-white hover:bg-navy-900',
        outline: 'border border-slate-300 bg-white text-navy-800 hover:bg-slate-50',
        ghost: 'text-navy-700 hover:bg-navy-50',
        danger: 'bg-red-600 text-white hover:bg-red-700',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, loading, children, disabled, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant }), className)} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-slate-200 bg-white shadow-sm', className)} {...p} />
);

export const Badge = ({ className, tone = 'purple', ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: 'purple' | 'navy' | 'green' | 'amber' | 'red' }) => {
  const tones = {
    purple: 'bg-brand-100 text-brand-700', navy: 'bg-navy-100 text-navy-700',
    green: 'bg-green-100 text-green-800', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800',
  };
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone], className)} {...p} />;
};

const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm placeholder:text-slate-400 focus:border-brand-600';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, ref) => <input ref={ref} className={cn(fieldClass, className)} {...p} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...p }, ref) => <textarea ref={ref} className={cn(fieldClass, 'min-h-24', className)} {...p} />);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...p }, ref) => <select ref={ref} className={cn(fieldClass, className)} {...p} />);

export const Field = ({ label, hint, error, htmlFor, children }: {
  label: string; hint?: string; error?: string; htmlFor: string; children: React.ReactNode;
}) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-sm font-medium text-navy-800">{label}</label>
    {children}
    {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
  </div>
);

export const Spinner = ({ label = 'Loading…' }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-12 text-slate-500">
    <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> <span>{label}</span>
  </div>
);

export const EmptyState = ({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) => (
  <Card className="flex flex-col items-center gap-2 px-6 py-12 text-center">
    <h3 className="text-lg font-semibold">{title}</h3>
    <p className="max-w-sm text-sm text-slate-500">{text}</p>
    {action}
  </Card>
);

export const ErrorMessage = ({ message }: { message: string }) => (
  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{message}</div>
);
