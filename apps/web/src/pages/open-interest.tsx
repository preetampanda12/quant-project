import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Brackets, Landmark, TrendingUp } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { SessionSelector } from '../components/session-selector';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { LoadingState, EmptyState, ErrorState } from '../components/data-state';
import { PriceOiChart } from '../charts/market-charts';
import { api, formatNumber, formatPercent, type SessionSummary } from '../services/api';
import { useUiStore } from '../stores/ui';

interface OiResponse { date: string; summary: SessionSummary | null; points: Array<{ timestamp: string; baseAssetOi: number; quoteValueOi: number }>; prices: Array<{ openTime: string; close: number }> }

export function OpenInterestPage() {
  const selected = useUiStore((state) => state.selectedDate);
  const query = useQuery({ queryKey: ['analytics-oi', selected], queryFn: () => api<OiResponse>(`/analytics/oi${selected ? `?date=${selected}` : ''}`) });
  const summary = query.data?.summary;
  const data = (query.data?.points ?? []).map((point) => ({ timestamp: point.timestamp, oi: Number(point.baseAssetOi), price: Number(query.data?.prices.find((price) => price.openTime === point.timestamp)?.close ?? NaN) || null }));
  return <><PageHeader eyebrow="Metric 01" title="Open interest analytics" description="Five-minute base-asset and quote-value OI observations, calculated using like-for-like units and compared with ETH price behavior." action={<SessionSelector />} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Opening OI" value={formatNumber(summary?.oiStart, { notation: 'compact' })} icon={Landmark} loading={query.isLoading}/><MetricCard label="Closing OI" value={formatNumber(summary?.oiEnd, { notation: 'compact' })} icon={TrendingUp} loading={query.isLoading}/><MetricCard label="Absolute change" value={formatNumber(summary?.oiChange, { notation: 'compact' })} detail={summary?.oiChangeQuote == null ? undefined : `${formatNumber(summary.oiChangeQuote, { notation: 'compact', style: 'currency', currency: 'USD' })} quote-value change`} icon={ArrowDownUp} tone={(summary?.oiChange ?? 0) >= 0 ? 'positive':'negative'} loading={query.isLoading}/><MetricCard label="Percentage change" value={formatPercent(summary?.oiChangePercent)} detail={summary?.oiPriceClassification ?? 'Classification unavailable'} icon={Brackets} tone={(summary?.oiChangePercent ?? 0) >= 0 ? 'positive':'negative'} loading={query.isLoading}/></div>
    <Card className="mt-5"><CardHeader><div><CardTitle>Price / OI relationship</CardTitle><p className="mt-1 text-xs text-muted">Descriptive co-movement; no causal or predictive claim</p></div><span className="mono-value text-xs text-muted">{query.data?.date}</span></CardHeader><CardContent>{query.isLoading ? <LoadingState /> : query.isError ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : data.length ? <PriceOiChart data={data} /> : <EmptyState detail="Binance returned no validated OI observations for this session." />}</CardContent></Card>
    <div className="mt-5 grid gap-5 md:grid-cols-2"><Card><CardHeader><CardTitle>Historical rank</CardTitle></CardHeader><CardContent><div className="mono-value text-3xl text-accent">{summary?.historicalRanks?.oiChangePercent == null ? '—' : `${formatNumber(summary.historicalRanks.oiChangePercent)}th`}</div><p className="mt-2 text-xs leading-5 text-muted">Percentile of OI change among comparable stored sessions. The archive is intentionally treated as a limited descriptive sample.</p></CardContent></Card><Card><CardHeader><CardTitle>Interpretation boundary</CardTitle></CardHeader><CardContent className="text-xs leading-5 text-muted">Rising or falling OI identifies changing open exposure, not who is correct, directional intent, or future price. The classification combines observed price and OI signs only.</CardContent></Card></div>
  </>;
}
