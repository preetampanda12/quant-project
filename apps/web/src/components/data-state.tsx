import { AlertCircle, Database, LoaderCircle } from 'lucide-react';
import { Button } from './ui/button';

export function LoadingState({ label = 'Loading verified market data…' }: { label?: string }) {
  return <div className="flex min-h-48 items-center justify-center gap-3 rounded-lg border border-line bg-surface text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin text-accent" />{label}</div>;
}
export function EmptyState({ title = 'No verified data available', detail }: { title?: string; detail: string }) {
  return <div className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface/60 px-6 text-center"><Database className="mb-4 h-7 w-7 text-slate-600" /><h3 className="text-sm font-semibold">{title}</h3><p className="mt-2 max-w-lg text-xs leading-5 text-muted">{detail}</p></div>;
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-negative/25 bg-negative/5 px-6 text-center"><AlertCircle className="mb-3 h-6 w-6 text-negative" /><h3 className="text-sm font-semibold">Data request failed</h3><p className="mt-2 max-w-lg text-xs text-muted">{error instanceof Error ? error.message : 'The service could not complete this request.'}</p>{retry && <Button className="mt-4" variant="outline" size="sm" onClick={retry}>Try again</Button>}</div>;
}
