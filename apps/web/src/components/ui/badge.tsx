import type { HTMLAttributes } from 'react';
import { cn } from '../../utils';

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) { return <span className={cn('inline-flex items-center rounded border border-line bg-panel px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted', className)} {...props} />; }
