import type { ReactNode } from 'react';
export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <header className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
    <div><p className="data-label mb-2 text-accent">{eyebrow}</p><h1 className="text-2xl font-semibold tracking-tight text-slate-50">{title}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{description}</p></div>
    {action && <div className="shrink-0">{action}</div>}
  </header>;
}
