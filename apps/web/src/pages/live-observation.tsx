import { useQuery } from '@tanstack/react-query';
import { Activity, Clock, Flame, Gauge, Landmark, Radio, RefreshCw, Users } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { api, formatIst, formatNumber, formatPercent, type MarketCurrent, type SessionSummary } from '../services/api';

interface CurrentSession { window: { start: string; end: string; deadline: string }; summary: SessionSummary | null; }

export function LiveObservationPage() {
  const market = useQuery({ queryKey: ['market-current'], queryFn: () => api<MarketCurrent>('/market/current'), refetchInterval: 15_000 });
  const session = useQuery({ queryKey: ['current-session'], queryFn: () => api<CurrentSession>('/session/current'), refetchInterval: 30_000 });
  const summary = session.data?.summary;
  const totalLiq = (summary?.totalLongLiquidationUsd ?? 0) + (summary?.totalShortLiquidationUsd ?? 0);
  return <><PageHeader eyebrow="Live collection" title="Observation window" description="Server-side ingestion continues independently of this browser. Exchange freshness and collection gaps are shown without interpolation." action={<div className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-xs text-muted"><Radio className="h-3.5 w-3.5 text-positive" />SSE connected</div>} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <MetricCard label="Mark price" value={market.data?.price == null ? 'Unavailable' : `$${formatNumber(market.data.price)}`} detail={market.data?.exchangeTime ? formatIst(market.data.exchangeTime, true) : 'Awaiting exchange'} icon={Activity} tone="accent" loading={market.isLoading}/>
      <MetricCard label="Current OI" value={formatNumber(market.data?.currentOpenInterest, { notation: 'compact' })} detail="Binance current OI endpoint" icon={Landmark} loading={market.isLoading}/>
      <MetricCard label="Indicative funding" value={market.data?.indicativeFundingRate == null ? 'Unavailable' : formatPercent(market.data.indicativeFundingRate * 100, 4)} detail="Indicative only · separate from confirmed events" icon={Clock} loading={market.isLoading}/>
      <MetricCard label="Latest observed OBI" value={market.data?.orderBook?.imbalance == null ? 'Unavailable' : formatNumber(market.data.orderBook.imbalance, { maximumFractionDigits: 4 })} detail="Top configured price levels" icon={Gauge} tone={(market.data?.orderBook?.imbalance ?? 0) >= 0 ? 'positive' : 'negative'} loading={market.isLoading}/>
      <MetricCard label="Top Trader L/S" value={summary?.topTraderLongShortRatio == null ? 'Unavailable' : `${formatNumber(summary.topTraderLongShortRatio, { maximumFractionDigits: 2 })} L/S`} detail={summary?.smartMoneyDivergence == null ? 'Whale margin skew' : `Divergence: ${summary.smartMoneyDivergence >= 0 ? '+' : ''}${formatNumber(summary.smartMoneyDivergence, { maximumFractionDigits: 2 })}`} icon={Users} tone={(summary?.topTraderLongShortRatio ?? 1) >= 1 ? 'positive' : 'negative'} loading={session.isLoading}/>
      <MetricCard label="Live Liquidations" value={totalLiq === 0 ? '$0' : `$${formatNumber(totalLiq, { notation: 'compact' })}`} detail={`${summary?.liquidationEventCount ?? 0} force order(s) captured`} icon={Flame} tone={summary?.netLiquidationUsd == null || summary.netLiquidationUsd === 0 ? 'neutral' : summary.netLiquidationUsd > 0 ? 'negative' : 'positive'} loading={session.isLoading}/>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Session collection coverage</CardTitle></CardHeader><CardContent className="space-y-5">{[
        ['Candles', summary?.candleCoverage], ['Open interest', summary?.oiCoverage], ['Taker volume', summary?.takerCoverage], ['Order book snapshots', summary?.obiCoverage],
      ].map(([label, value]) => <div key={String(label)}><div className="mb-2 flex justify-between text-xs"><span>{label}</span><span className="mono-value text-muted">{value == null ? 'Unavailable' : `${formatNumber(Number(value))}%`}</span></div><Progress value={Number(value ?? 0)} /></div>)}<p className="text-[11px] leading-5 text-muted">Interval coverage grows while the session is active. Order-book coverage cannot be backfilled.</p></CardContent></Card>
      <Card><CardHeader><CardTitle>Exchange and pipeline state</CardTitle><RefreshCw className="h-4 w-4 text-slate-600" /></CardHeader><CardContent className="space-y-3 text-xs"><StateRow label="Window start" value={session.data ? formatIst(session.data.window.start, true) : '—'} /><StateRow label="Window end" value={session.data ? formatIst(session.data.window.end, true) : '—'} /><StateRow label="Report deadline" value={session.data ? formatIst(session.data.window.deadline, true) : '—'} /><StateRow label="Session source" value={summary?.sourceType ?? 'Not initialized'} /><StateRow label="Validity" value={summary ? `${formatNumber(summary.validity)}%` : '—'} /><StateRow label="Statistical confidence" value={summary?.statisticalConfidence ?? 'Not evaluated'} />{market.data?.warnings?.map((warning) => <p className="rounded border border-warning/20 bg-warning/5 p-3 text-warning" key={warning}>{warning}</p>)}</CardContent></Card>
    </div>
  </>;
}

function StateRow({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between border-b border-line/70 py-2 last:border-0"><span className="text-muted">{label}</span><span className="mono-value text-right text-slate-200">{value}</span></div>; }
