import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrainCircuit, ExternalLink, Newspaper, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '../components/data-state';
import { api, formatIst } from '../services/api';
import { cn } from '../utils';

interface NewsArticle {
  id: string;
  canonicalUrl: string;
  sourceName: string;
  sourceType: 'OFFICIAL' | 'MEDIA';
  title: string;
  description: string | null;
  publishedAt: string;
  relevanceScore: number;
  credibilityScore: number;
  eventType: string | null;
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'UNCERTAIN' | null;
  impactHorizon: string | null;
  impactScore: number | null;
  confidence: number | null;
  aiSummary: string | null;
  aiRationale: string | null;
  aiAnalyzedAt: string | null;
  analysisVersion: number;
  marketConfirmation: 'CONFIRMED' | 'CONTRADICTED' | 'UNCONFIRMED' | 'UNAVAILABLE' | 'PENDING' | null;
  contentFetchedAt: string | null;
  marketReaction: {
    baselineAt: string | null;
    baselinePrice: number | null;
    after5mPercent: number | null;
    after30mPercent: number | null;
    methodology: string;
  };
}

interface NewsResponse {
  articles: NewsArticle[];
  stats: { total: number; highImpact: number; official: number };
  lastSuccessAt: string | null;
  checkpoints: Array<{ id: string; dataset: string; lastSuccessAt: string | null; lastError: string | null }>;
}

const sentimentTone: Record<string, string> = {
  BULLISH: 'border-positive/25 bg-positive/5 text-positive',
  BEARISH: 'border-negative/25 bg-negative/5 text-negative',
  NEUTRAL: 'border-slate-600 text-slate-300',
  UNCERTAIN: 'border-warning/25 bg-warning/5 text-warning',
};

const confirmationTone: Record<string, string> = {
  CONFIRMED: 'border-positive/25 bg-positive/5 text-positive',
  CONTRADICTED: 'border-negative/25 bg-negative/5 text-negative',
  UNCONFIRMED: 'border-warning/25 bg-warning/5 text-warning',
  UNAVAILABLE: 'border-slate-600 text-muted',
  PENDING: 'border-accent/25 text-accent',
};

function confidenceLabel(value: number | null) {
  if (value == null) return 'Pending';
  if (value >= 80) return 'High confidence';
  if (value >= 55) return 'Moderate confidence';
  return 'Low confidence';
}

function reactionValue(value: number | null) {
  if (value == null) return 'Unavailable';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function NewsPage() {
  const client = useQueryClient();
  const [sourceType, setSourceType] = useState<'ALL' | 'OFFICIAL' | 'MEDIA'>('ALL');
  const [minImpact, setMinImpact] = useState(0);
  const query = useQuery({
    queryKey: ['news', sourceType, minImpact],
    queryFn: () => api<NewsResponse>(`/news?limit=75&sourceType=${sourceType}&minImpact=${minImpact}`),
    refetchInterval: 60_000,
  });
  const refresh = useMutation({
    mutationFn: () => api<{ queued: boolean }>('/news/refresh', { method: 'POST' }),
    onSuccess: () => window.setTimeout(() => void client.invalidateQueries({ queryKey: ['news'] }), 3_000),
  });
  const sourceCheckpoints = query.data?.checkpoints.filter((point) => point.dataset !== 'news_ai_analysis') ?? [];
  const healthySources = sourceCheckpoints.filter((point) => !point.lastError).length;
  const allSources = sourceCheckpoints.length;
  const fallbackActive = Boolean(sourceCheckpoints.find((point) => point.dataset === 'news_gdelt')?.lastError)
    && !sourceCheckpoints.find((point) => point.dataset === 'news_google_news')?.lastError;

  return <>
    <PageHeader
      eyebrow="Evidence-linked intelligence"
      title="ETH news intelligence"
      description="Free GDELT discovery plus official Ethereum, SEC, and Federal Reserve feeds. Groq classifies potential ETH impact; every conclusion remains linked to the original source."
      action={<Button variant="outline" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
        <RefreshCw className={cn('h-4 w-4', refresh.isPending && 'animate-spin')} />
        {refresh.isPending ? 'Queued' : 'Refresh now'}
      </Button>}
    />

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Relevant stories" value={String(query.data?.stats.total ?? '—')} detail="Current filter" icon={Newspaper} loading={query.isLoading} />
      <MetricCard label="High-impact review" value={String(query.data?.stats.highImpact ?? '—')} detail="AI impact score ≥ 70" icon={Zap} tone="warning" loading={query.isLoading} />
      <MetricCard label="Official sources" value={String(query.data?.stats.official ?? '—')} detail="Primary-source announcements" icon={ShieldCheck} tone="positive" loading={query.isLoading} />
      <MetricCard label="Source health" value={fallbackActive ? 'COVERED' : allSources ? `${healthySources}/${allSources}` : '—'} detail={fallbackActive ? `GDELT unavailable · Google fallback active` : query.data?.lastSuccessAt ? `Updated ${formatIst(query.data.lastSuccessAt)}` : 'Waiting for first ingestion'} icon={BrainCircuit} tone={healthySources === allSources && allSources > 0 || fallbackActive ? 'positive' : 'warning'} loading={query.isLoading} />
    </div>

    <Card className="mt-5">
      <CardHeader className="flex-wrap">
        <div><CardTitle>Live evidence feed</CardTitle><p className="mt-1 text-xs text-muted">Impact is an AI classification, not a price prediction or trade signal.</p></div>
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'OFFICIAL', 'MEDIA'] as const).map((value) => <Button key={value} size="sm" variant={sourceType === value ? 'default' : 'outline'} onClick={() => setSourceType(value)}>{value === 'ALL' ? 'All sources' : value === 'OFFICIAL' ? 'Official only' : 'Media'}</Button>)}
          <Button size="sm" variant={minImpact === 70 ? 'default' : 'outline'} onClick={() => setMinImpact(minImpact === 70 ? 0 : 70)}>High impact</Button>
        </div>
      </CardHeader>
      <CardContent>
        {query.isLoading ? <LoadingState label="Loading verified news records…" /> : query.isError ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : !query.data?.articles.length ? <EmptyState title="No matching news yet" detail="The collector only stores ETH-relevant items. Refresh after the worker completes its first ingestion cycle." /> : <div className="divide-y divide-line">
          {query.data.articles.map((article) => <article key={article.id} className="py-5 first:pt-0 last:pb-0">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge className={article.sourceType === 'OFFICIAL' ? 'border-positive/25 text-positive' : ''}>{article.sourceType}</Badge>
                  <Badge>{article.eventType ?? 'GENERAL'}</Badge>
                  <span className="text-[11px] text-muted">{article.sourceName} · {formatIst(article.publishedAt, true)}</span>
                  {article.contentFetchedAt && <Badge className="border-accent/25 text-accent">FULL OFFICIAL TEXT</Badge>}
                </div>
                <a href={article.canonicalUrl} target="_blank" rel="noreferrer" className="group inline-flex items-start gap-2 text-sm font-semibold leading-6 text-slate-100 hover:text-accent">
                  <span>{article.title}</span><ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 opacity-50 group-hover:opacity-100" />
                </a>
                {article.aiSummary ? <p className="mt-2 max-w-4xl text-xs leading-5 text-slate-300">{article.aiSummary}</p> : article.description ? <p className="mt-2 line-clamp-2 max-w-4xl text-xs leading-5 text-muted">{article.description}</p> : null}
                {article.aiRationale && <p className="mt-2 max-w-4xl border-l border-accent/40 pl-3 text-[11px] leading-5 text-muted"><span className="text-slate-400">Evidence note:</span> {article.aiRationale}</p>}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted" title={article.marketReaction.methodology}>
                  <span>Market reaction 5m <b className={cn('font-mono', (article.marketReaction.after5mPercent ?? 0) > 0 ? 'text-positive' : (article.marketReaction.after5mPercent ?? 0) < 0 ? 'text-negative' : 'text-slate-400')}>{reactionValue(article.marketReaction.after5mPercent)}</b></span>
                  <span>30m <b className={cn('font-mono', (article.marketReaction.after30mPercent ?? 0) > 0 ? 'text-positive' : (article.marketReaction.after30mPercent ?? 0) < 0 ? 'text-negative' : 'text-slate-400')}>{reactionValue(article.marketReaction.after30mPercent)}</b></span>
                  <span>Correlation only</span>
                </div>
              </div>
              <div className="flex min-w-48 flex-row gap-3 xl:flex-col xl:items-end">
                <Badge className={article.sentiment ? sentimentTone[article.sentiment] : 'text-muted'}>{article.sentiment ?? 'ANALYSIS PENDING'}</Badge>
                <Badge className={article.marketConfirmation ? confirmationTone[article.marketConfirmation] : 'text-muted'}>MARKET {article.marketConfirmation ?? 'PENDING'}</Badge>
                <div className="text-right text-[11px] leading-5 text-muted">
                  <div>Impact <span className="font-mono text-slate-200">{article.impactScore ?? '—'}/100</span></div>
                  <div>{confidenceLabel(article.confidence)}{article.confidence == null ? '' : ` · ${article.confidence}%`}</div>
                  <div>{article.impactHorizon?.replaceAll('_', ' ') ?? 'Horizon pending'}</div>
                </div>
              </div>
            </div>
          </article>)}
        </div>}
      </CardContent>
    </Card>

    {refresh.isError && <p className="mt-3 text-xs text-negative">Refresh could not be queued. Automatic collection will continue.</p>}
  </>;
}
