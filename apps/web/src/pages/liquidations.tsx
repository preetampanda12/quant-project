import { useQuery } from '@tanstack/react-query';
import { Flame, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { SessionSelector } from '../components/session-selector';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { LoadingState, EmptyState, ErrorState } from '../components/data-state';
import { LiquidationBarsChart } from '../charts/market-charts';
import { Badge } from '../components/ui/badge';
import { api, formatIst, formatNumber, type LiquidationData } from '../services/api';
import { useUiStore } from '../stores/ui';
import { cn } from '../utils';

export function LiquidationsPage() {
  const selected = useUiStore((state) => state.selectedDate);
  const query = useQuery({
    queryKey: ['analytics-liquidations', selected],
    queryFn: () => api<LiquidationData>(`/analytics/liquidations${selected ? `?date=${selected}` : ''}`),
    refetchInterval: 30_000,
  });

  const summary = query.data?.summary;
  const metrics = query.data?.metrics;
  const events = metrics?.events ?? [];

  // Group events by 5-minute buckets for clean chart display
  const chartDataMap = new Map<string, { timestamp: string; longUsd: number; shortUsd: number }>();
  events.forEach((ev) => {
    const timeMs = new Date(ev.timestamp).getTime();
    const bucketMs = Math.floor(timeMs / 300_000) * 300_000;
    const bucketIso = new Date(bucketMs).toISOString();
    const existing = chartDataMap.get(bucketIso) ?? { timestamp: bucketIso, longUsd: 0, shortUsd: 0 };
    if (ev.liquidatedSide === 'LONG' || ev.side === 'SELL') {
      existing.longUsd += ev.notionalUsd;
    } else {
      existing.shortUsd += ev.notionalUsd;
    }
    chartDataMap.set(bucketIso, existing);
  });
  const chartData = [...chartDataMap.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const totalLong = summary?.totalLongLiquidationUsd ?? metrics?.totalLongUsd ?? 0;
  const totalShort = summary?.totalShortLiquidationUsd ?? metrics?.totalShortUsd ?? 0;
  const totalUsd = totalLong + totalShort;
  const netUsd = totalLong - totalShort;
  const streamConnected = query.data?.streamStatus.connected ?? false;

  return (
    <>
      <PageHeader
        eyebrow="Metric 06"
        title="Forced Liquidations & Cascade Risk"
        description="Tracks forced liquidation orders streamed directly from Binance USDⓈ-M WebSocket feed, separating long flush-outs from short squeezes."
        action={<SessionSelector />}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total Liquidations"
          value={totalUsd === 0 ? '$0' : `$${formatNumber(totalUsd, { notation: 'compact' })}`}
          detail={streamConnected ? `${summary?.liquidationEventCount ?? metrics?.eventCount ?? 0} events · Binance stream connected` : 'Binance stream disconnected'}
          icon={Flame}
          tone="accent"
          loading={query.isLoading}
        />
        <MetricCard
          label="Long Liquidations (Forced Sell)"
          value={totalLong === 0 ? '$0' : `$${formatNumber(totalLong, { notation: 'compact' })}`}
          detail="Bull stops triggered on downside"
          icon={TrendingDown}
          tone="negative"
          loading={query.isLoading}
        />
        <MetricCard
          label="Short Liquidations (Forced Buy)"
          value={totalShort === 0 ? '$0' : `$${formatNumber(totalShort, { notation: 'compact' })}`}
          detail="Bear stops triggered on upside"
          icon={TrendingUp}
          tone="positive"
          loading={query.isLoading}
        />
        <MetricCard
          label="Net Squeeze Asymmetry"
          value={netUsd === 0 ? 'Balanced' : netUsd > 0 ? 'Long Flush-Out' : 'Short Squeeze'}
          detail={netUsd !== 0 ? `Net delta: $${formatNumber(Math.abs(netUsd), { notation: 'compact' })}` : 'Symmetric liquidation volume'}
          icon={ShieldCheck}
          tone={netUsd > 0 ? 'negative' : netUsd < 0 ? 'positive' : 'neutral'}
          loading={query.isLoading}
        />
      </div>

      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Forced Liquidation Volume Distribution</CardTitle>
            <p className="mt-1 text-xs text-muted">
              5-minute aggregated liquidation notional in USD. Red indicates long liquidations; green indicates short liquidations.
            </p>
          </div>
          <span className="mono-value text-xs text-muted">{query.data?.date}</span>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <LoadingState />
          ) : query.isError ? (
            <ErrorState error={query.error} retry={() => void query.refetch()} />
          ) : chartData.length ? (
            <LiquidationBarsChart data={chartData} />
          ) : (
            <EmptyState detail={streamConnected ? 'Binance stream is connected. No ETHUSDT forced liquidation occurred while live capture was active.' : 'Liquidation stream is disconnected. Start or inspect the worker to resume live capture.'} />
          )}
        </CardContent>
      </Card>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cascade Dynamics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs leading-5 text-muted">
            <p>
              <strong className="text-slate-200">Liquidation cascades:</strong> Occur when forced market orders consume available order-book depth, slipping price further into adjacent stop levels.
            </p>
            <p>
              When massive long liquidations dry up and open interest stabilizes, markets frequently establish session swing lows due to seller exhaustion.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Data Capture Methodology</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs leading-5 text-muted">
            <p>
              Binance deprecated historical public REST endpoints for liquidations (<code className="text-slate-300">/fapi/v1/allForceOrders</code>).
            </p>
            <p>
              ETH Session Intelligence monitors the official all-market live stream, filters verified USDâ“ˆ-M ETHUSDT force orders, and saves them directly to PostgreSQL during the observation window.
            </p>
          </CardContent>
        </Card>
      </div>

      {events.length > 0 && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>Captured Force Orders ({events.length})</CardTitle>
            <span className="text-xs text-muted">Latest events</span>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
                    <th className="px-3 py-2 font-semibold">Time (IST)</th>
                    <th className="px-3 py-2 font-semibold">Liquidated Side</th>
                    <th className="px-3 py-2 text-right font-semibold">Bankruptcy Price</th>
                    <th className="px-3 py-2 text-right font-semibold">ETH Quantity</th>
                    <th className="px-3 py-2 text-right font-semibold">Notional USD</th>
                  </tr>
                </thead>
                <tbody>
                  {events.slice(-20).reverse().map((ev, idx) => (
                    <tr key={idx} className="border-b border-line/60 text-slate-300 transition-colors last:border-0 hover:bg-panel/70">
                      <td className="mono-value px-3 py-2 text-slate-400">{formatIst(ev.timestamp)}</td>
                      <td className="px-3 py-2">
                        <Badge className={cn(ev.liquidatedSide === 'LONG' ? 'border-negative/25 text-negative' : 'border-positive/25 text-positive')}>
                          {ev.liquidatedSide}
                        </Badge>
                      </td>
                      <td className="mono-value px-3 py-2 text-right">${formatNumber(ev.price, { minimumFractionDigits: 2 })}</td>
                      <td className="mono-value px-3 py-2 text-right">{formatNumber(ev.quantity, { maximumFractionDigits: 3 })} ETH</td>
                      <td className="mono-value px-3 py-2 text-right text-slate-100 font-semibold">${formatNumber(ev.notionalUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
