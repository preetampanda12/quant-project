import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Bot, Clock3, Database, Flame, Gauge, Landmark, Radio, Users, Waves } from 'lucide-react';
import { api, dateKey, formatIst, formatNumber, formatPercent, type LiquidationData, type MarketCurrent, type SessionSummary } from '../services/api';
import { PageHeader } from '../components/page-header';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { LoadingState, EmptyState } from '../components/data-state';
import { SessionTable } from '../components/session-table';
import { PriceOiChart } from '../charts/market-charts';

interface OiData { points: Array<{ timestamp: string; baseAssetOi: number }>; prices: Array<{ openTime: string; close: number }>; }

export function OverviewPage() {
  const countdown = useObservationCountdown();
  const active = new Date().getUTCHours() < 12;
  const market = useQuery({ queryKey: ['market-current'], queryFn: () => api<MarketCurrent>('/market/current'), refetchInterval: 30_000 });
  const sessions = useQuery({ queryKey: ['sessions', 20], queryFn: () => api<SessionSummary[]>('/sessions/recent?limit=20'), refetchInterval: active ? 30_000 : false });
  const latest = sessions.data?.[0];
  const date = latest ? dateKey(latest.sessionDate) : null;
  const oi = useQuery({ queryKey: ['oi-overview', date], queryFn: () => api<OiData>(`/analytics/oi?date=${date}`), enabled: Boolean(date), refetchInterval: active ? 30_000 : false });
  const liquidations = useQuery({ queryKey: ['liquidations-overview', date], queryFn: () => api<LiquidationData>(`/analytics/liquidations?date=${date}`), enabled: Boolean(date), refetchInterval: 30_000 });
  const chartData = (oi.data?.points ?? []).map((point) => ({ timestamp: point.timestamp, oi: Number(point.baseAssetOi), price: Number(oi.data?.prices.find((price) => price.openTime === point.timestamp)?.close ?? NaN) || null }));
  const report = latest?.aiReports?.[0];
  const liquidationMetrics = liquidations.data?.metrics;
  const totalLiq = liquidationMetrics?.totalUsd ?? (latest?.totalLongLiquidationUsd ?? 0) + (latest?.totalShortLiquidationUsd ?? 0);
  const liquidationCount = liquidationMetrics?.eventCount ?? latest?.liquidationEventCount ?? 0;
  const liquidationConnected = liquidations.data?.streamStatus?.connected ?? false;
  return <>
    <PageHeader eyebrow="Market command center" title="ETH Session Intelligence" description="Verified ETHUSDT perpetual research across the Asia Session Analysis Window. Metrics are calculated from persisted Binance observations—not generated estimates." />
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <MetricCard label="ETHUSDT Mark Price" value={market.data?.price == null ? 'Unavailable' : `$${formatNumber(market.data.price, { minimumFractionDigits: 2 })}`} detail={market.data?.exchangeTime ? `Exchange update ${formatIst(market.data.exchangeTime)}` : 'Awaiting Binance'} icon={Activity} tone="accent" loading={market.isLoading} />
      <MetricCard label="Observation Status" value={active ? 'ACTIVE' : 'CLOSED'} detail={`${active ? 'Closes' : 'Opens'} in ${countdown}`} icon={Radio} tone={active ? 'positive' : 'neutral'} />
      <MetricCard label="Open Interest Change" value={formatPercent(latest?.oiChangePercent)} detail={latest?.oiPriceClassification ?? 'No completed session'} icon={Landmark} tone={(latest?.oiChangePercent ?? 0) >= 0 ? 'positive' : 'negative'} loading={sessions.isLoading} />
      <MetricCard label="Aggregated Taker CVD" value={formatNumber(latest?.cumulativeDelta, { notation: 'compact' })} detail={latest ? `Session ${date}` : 'Five-minute taker volume'} icon={Waves} tone={(latest?.cumulativeDelta ?? 0) >= 0 ? 'positive' : 'negative'} loading={sessions.isLoading} />
      <MetricCard label="Latest Confirmed Funding" value={latest?.latestFundingRate == null ? 'Unavailable' : formatPercent(latest.latestFundingRate * 100, 4)} detail={`${latest?.fundingEventCount ?? 0} event(s) in session`} icon={Clock3} loading={sessions.isLoading} />
      <MetricCard label="Top Trader Positioning" value={latest?.topTraderLongShortRatio == null ? 'Unavailable' : `${formatNumber(latest.topTraderLongShortRatio, { maximumFractionDigits: 2 })} L/S`} detail={latest?.smartMoneyDivergence == null ? 'Whales margin skew' : `Divergence: ${latest.smartMoneyDivergence >= 0 ? '+' : ''}${formatNumber(latest.smartMoneyDivergence, { maximumFractionDigits: 2 })} vs Retail`} icon={Users} tone={(latest?.topTraderLongShortRatio ?? 1) >= 1 ? 'positive' : 'negative'} loading={sessions.isLoading} />
      <MetricCard label="Session Liquidations" value={!liquidationConnected && liquidationCount === 0 ? 'Unavailable' : totalLiq === 0 ? '$0' : `$${formatNumber(totalLiq, { notation: 'compact' })}`} detail={liquidationConnected ? `${liquidationCount} ETH force orders · listening live` : liquidations.isLoading ? 'Checking Binance stream' : 'Liquidation stream disconnected'} icon={Flame} tone={latest?.netLiquidationUsd == null || latest.netLiquidationUsd === 0 ? 'neutral' : latest.netLiquidationUsd > 0 ? 'negative' : 'positive'} loading={sessions.isLoading || liquidations.isLoading} />
      <MetricCard label="Live Order Book Imbalance" value={market.data?.orderBook?.imbalance == null ? 'Unavailable' : formatNumber(market.data.orderBook.imbalance, { maximumFractionDigits: 4 })} detail={market.data?.orderBook ? `Snapshot ${formatIst(market.data.orderBook.timestamp)}` : 'Live collection required'} icon={Gauge} tone={(market.data?.orderBook?.imbalance ?? 0) >= 0 ? 'positive' : 'negative'} loading={market.isLoading} />
      <MetricCard label="Data Completeness" value={latest ? `${formatNumber(latest.completeness)}%` : 'Unavailable'} detail="Core interval datasets; not prediction accuracy" icon={Database} tone={(latest?.completeness ?? 0) >= 95 ? 'positive' : 'warning'} loading={sessions.isLoading} />
      <MetricCard label="Latest AI Report" value={report?.status ?? 'NOT GENERATED'} detail={report?.publishedAt ? `Published ${formatIst(report.publishedAt, true)}` : 'Groq key and finalized session required'} icon={Bot} tone={report?.status === 'PUBLISHED' ? 'positive' : 'neutral'} loading={sessions.isLoading} />
    </section>
    <section className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_.85fr]">
      <Card><CardHeader><div><CardTitle>Price / open interest structure</CardTitle><p className="mt-1 text-xs text-muted">Dual-axis, persisted five-minute observations · {date ?? 'no session'}</p></div></CardHeader><CardContent>{oi.isLoading ? <LoadingState /> : chartData.length ? <PriceOiChart data={chartData} /> : <EmptyState detail="No comparable price and open-interest intervals are stored yet. Start the worker to run the real Binance backfill." />}</CardContent></Card>
      <Card><CardHeader><CardTitle>Research guardrails</CardTitle></CardHeader><CardContent className="space-y-4 text-xs leading-5 text-muted">
        <div className="border-l-2 border-accent pl-3"><strong className="block text-slate-200">No execution layer</strong>This platform describes observed market structure and never places trades.</div>
        <div className="border-l-2 border-cyan pl-3"><strong className="block text-slate-200">Historical OBI is nullable</strong>Binance depth snapshots cannot be downloaded retrospectively. Collection starts at activation.</div>
        <div className="border-l-2 border-warning pl-3"><strong className="block text-slate-200">Limited statistical sample</strong>Percentiles and similarity scores are descriptive, not a directional model.</div>
        {latest?.missingData?.length ? <div className="rounded border border-warning/20 bg-warning/5 p-3"><div className="data-label mb-2 text-warning">Latest gaps</div>{latest.missingData.map((gap) => <p key={gap}>• {gap}</p>)}</div> : null}
      </CardContent></Card>
    </section>
    <Card className="mt-5"><CardHeader><CardTitle>Previous 20 observation sessions</CardTitle><span className="text-xs text-muted">Newest first</span></CardHeader>{sessions.isLoading ? <CardContent><LoadingState /></CardContent> : sessions.data?.length ? <SessionTable sessions={sessions.data} compact /> : <CardContent><EmptyState detail="No sessions are stored. Start PostgreSQL, Redis, the API, and worker; the first worker startup triggers the real 20-session backfill." /></CardContent>}</Card>
  </>;
}

function useObservationCountdown() {
  const calculate = () => {
    const now = new Date();
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const target = now.getUTCHours() < 12 ? midnight + 12 * 60 * 60_000 : midnight + 24 * 60 * 60_000;
    const remaining = Math.max(0, target - now.getTime());
    const hours = Math.floor(remaining / 3_600_000);
    const minutes = Math.floor((remaining % 3_600_000) / 60_000);
    const seconds = Math.floor((remaining % 60_000) / 1_000);
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
  };
  const [countdown, setCountdown] = useState(calculate);
  useEffect(() => { const timer = setInterval(() => setCountdown(calculate()), 1_000); return () => clearInterval(timer); }, []);
  return countdown;
}
