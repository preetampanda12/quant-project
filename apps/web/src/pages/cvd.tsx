import { useQuery } from '@tanstack/react-query';
import { Scale, Sigma, TrendingDown, TrendingUp } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { SessionSelector } from '../components/session-selector';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '../components/data-state';
import { PriceCvdChart, TakerBars } from '../charts/market-charts';
import { api, formatNumber, formatPercent, type SessionSummary } from '../services/api';
import { useUiStore } from '../stores/ui';

interface CvdResponse { date: string; label: string; summary: SessionSummary | null; metrics: { totalBuy: number; totalSell: number; cumulativeDelta: number; normalizedDelta: number | null; points: Array<{timestamp: string; buy: number; sell: number; cvd: number}> } | null; prices: Array<{openTime: string; close: number}> }

export function CvdPage() {
  const selected = useUiStore((state) => state.selectedDate);
  const query = useQuery({ queryKey: ['analytics-cvd', selected], queryFn: () => api<CvdResponse>(`/analytics/cvd${selected ? `?date=${selected}` : ''}`) });
  const metrics = query.data?.metrics;
  const priceCvd = (metrics?.points ?? []).map((point) => ({ timestamp: point.timestamp, cvd: point.cvd, price: Number(query.data?.prices.find((price) => price.openTime === point.timestamp)?.close ?? NaN) || null }));
  return <><PageHeader eyebrow="Metric 02" title="Aggregated Taker CVD" description="Session-reset cumulative delta from Binance five-minute taker buy and sell volume. This is aggregated interval data—not tick-level reconstructed CVD." action={<SessionSelector />} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Taker buy volume" value={formatNumber(metrics?.totalBuy, { notation:'compact' })} icon={TrendingUp} tone="positive" loading={query.isLoading}/><MetricCard label="Taker sell volume" value={formatNumber(metrics?.totalSell, {notation:'compact'})} icon={TrendingDown} tone="negative" loading={query.isLoading}/><MetricCard label="Cumulative delta" value={formatNumber(metrics?.cumulativeDelta,{notation:'compact'})} icon={Sigma} tone={(metrics?.cumulativeDelta??0)>=0?'positive':'negative'} loading={query.isLoading}/><MetricCard label="Normalized delta" value={metrics?.normalizedDelta == null?'—':formatPercent(metrics.normalizedDelta*100,3)} detail="Delta / total taker volume" icon={Scale} tone={(metrics?.normalizedDelta??0)>=0?'positive':'negative'} loading={query.isLoading}/></div>
    <Card className="mt-5"><CardHeader><div><CardTitle>ETH price vs cumulative delta</CardTitle><p className="mt-1 text-xs text-muted">Divergence is descriptive and does not establish causation</p></div></CardHeader><CardContent>{query.isLoading?<LoadingState/>:query.isError?<ErrorState error={query.error}/>:priceCvd.length?<PriceCvdChart data={priceCvd}/>:<EmptyState detail="No validated taker-volume intervals are stored for this session."/>}</CardContent></Card>
    <Card className="mt-5"><CardHeader><CardTitle>Interval taker volume</CardTitle></CardHeader><CardContent>{metrics?.points?.length?<TakerBars data={metrics.points}/>:<EmptyState detail="Taker buy/sell interval volume is unavailable."/>}</CardContent></Card>
  </>;
}
