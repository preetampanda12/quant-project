import type { LucideIcon } from 'lucide-react';
import { Card } from './ui/card';
import { cn } from '../utils';

export function MetricCard({ label, value, detail, icon: Icon, tone = 'neutral', loading = false }: {
  label: string; value: string; detail?: string; icon: LucideIcon; tone?: 'positive' | 'negative' | 'neutral' | 'accent' | 'warning'; loading?: boolean;
}) {
  const color = { positive: 'text-positive', negative: 'text-negative', neutral: 'text-slate-100', accent: 'text-accent', warning: 'text-warning' }[tone];
  return <Card className="min-h-[132px] p-4 transition-colors hover:border-slate-600/70">
    <div className="flex items-start justify-between gap-3">
      <span className="data-label">{label}</span>
      <Icon className="h-4 w-4 text-slate-600" aria-hidden />
    </div>
    {loading ? <div className="mt-6 h-7 w-28 animate-pulse rounded bg-slate-800" /> : <div className={cn('mono-value mt-5 text-2xl font-semibold', color)}>{value}</div>}
    {detail && <p className="mt-2 truncate text-xs text-muted" title={detail}>{detail}</p>}
  </Card>;
}
