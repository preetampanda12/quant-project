import { cn } from '../../utils';
export function Progress({ value, className }: { value: number; className?: string }) { const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0)); return <div className={cn('h-1.5 overflow-hidden rounded-full bg-slate-800', className)}><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${width}%` }} /></div>; }
