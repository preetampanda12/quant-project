import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../utils';

const variants = cva('focus-ring inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-45', { variants: {
  variant: { default: 'bg-accent px-4 py-2 text-slate-950 hover:bg-accent/90', outline: 'border border-line bg-panel px-4 py-2 text-slate-200 hover:border-slate-500 hover:bg-slate-800', ghost: 'px-3 py-2 text-muted hover:bg-panel hover:text-slate-100', danger: 'bg-negative/15 px-4 py-2 text-negative hover:bg-negative/25' },
  size: { default: 'h-9', sm: 'h-8 text-xs', icon: 'h-9 w-9 p-0' },
}, defaultVariants: { variant: 'default', size: 'default' } });

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants>>(({ className, variant, size, ...props }, ref) => <button ref={ref} className={cn(variants({ variant, size }), className)} {...props} />);
Button.displayName = 'Button';
