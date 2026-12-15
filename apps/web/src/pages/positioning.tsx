import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Compass, ShieldAlert, Users } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { SessionSelector } from '../components/session-selector';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { LoadingState, EmptyState, ErrorState } from '../components/data-state';
import { PositioningRatioChart } from '../charts/market-charts';
import { api, formatNumber, formatPercent, type PositioningData } from '../services/api';
import { useUiStore } from '../stores/ui';

export function PositioningPage() {
  const selected = useUiStore((state) => state.selectedDate);
  const query = useQuery({
    queryKey: ['analytics-positioning', selected],
    queryFn: () => api<PositioningData>(`/analytics/positioning${selected ? `?date=${selected}` : ''}`),
  });

  const summary = query.data?.summary;
  const metrics = query.data?.metrics;
  const chartData = (metrics?.points ?? []).map((p) => ({
    timestamp: p.timestamp,
    topRatio: p.topLongShortRatio,
    globalRatio: p.globalLongShortRatio,
  }));

  const divergence = summary?.smartMoneyDivergence;
  const divergenceTone = divergence == null ? 'neutral' : divergence > 0.1 ? 'positive' : divergence < -0.1 ? 'negative' : 'neutral';

  return (
    <>
      <PageHeader
        eyebrow="Metric 05"
        title="Top Trader vs Retail Positioning"
        description="Tracks Smart Money Divergence by contrasting Binance Top Trader (whale) positioning ratios against Global Retail accounts in 5-minute intervals."
        action={<SessionSelector />}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Top Trader L/S (Whales)"
          value={summary?.topTraderLongShortRatio == null ? 'Unavailable' : `${formatNumber(summary.topTraderLongShortRatio, { maximumFractionDigits: 3 })}`}
          detail={summary?.topTraderLongEnd != null ? `Long: ${formatPercent(summary.topTraderLongEnd * 100, 1)} | Short: ${formatPercent(summary.topTraderShortEnd! * 100, 1)}` : 'Top 20% by margin balance'}
          icon={Users}
          tone={(summary?.topTraderLongShortRatio ?? 1) >= 1 ? 'positive' : 'negative'}
          loading={query.isLoading}
        />
        <MetricCard
          label="Global Account L/S (Retail)"
          value={summary?.globalLongShortRatio == null ? 'Unavailable' : `${formatNumber(summary.globalLongShortRatio, { maximumFractionDigits: 3 })}`}
          detail={summary?.globalLongEnd != null ? `Long: ${formatPercent(summary.globalLongEnd * 100, 1)} | Short: ${formatPercent(summary.globalShortEnd! * 100, 1)}` : 'All active perp accounts'}
          icon={ArrowLeftRight}
          tone={(summary?.globalLongShortRatio ?? 1) >= 1 ? 'positive' : 'negative'}
          loading={query.isLoading}
        />
        <MetricCard
          label="Smart Money Divergence"
          value={divergence == null ? 'Unavailable' : `${divergence >= 0 ? '+' : ''}${formatNumber(divergence, { maximumFractionDigits: 3 })}`}
          detail="Top Trader Ratio minus Retail Ratio"
          icon={Compass}
          tone={divergenceTone}
          loading={query.isLoading}
        />
        <MetricCard
          label="Positioning Bias"
          value={metrics?.bias ?? 'Balanced'}
          detail="Determined by whale vs retail spread"
          icon={ShieldAlert}
          tone={metrics?.bias?.includes('Bullish') ? 'positive' : metrics?.bias?.includes('Bearish') ? 'negative' : 'neutral'}
          loading={query.isLoading}
        />
      </div>

      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Whale vs Retail Positioning Ratio Timeline</CardTitle>
            <p className="mt-1 text-xs text-muted">
              Values &gt; 1.0 denote Net-Long bias; values &lt; 1.0 denote Net-Short bias. The spread highlights institutional asymmetry.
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
            <PositioningRatioChart data={chartData} />
          ) : (
            <EmptyState detail="No validated positioning intervals found for this session." />
          )}
        </CardContent>
      </Card>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Smart Money Divergence Concept</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs leading-5 text-muted">
            <p>
              <strong className="text-slate-200">Bullish Squeeze Setup:</strong> When Top Traders (Whales) maintain a high Long/Short ratio while Retail accounts are heavily short, market makers and institutional desks frequently drive price higher into retail stops.
            </p>
            <p>
              <strong className="text-slate-200">Bearish Distribution Setup:</strong> Conversely, when Retail is aggressively chasing longs while Top Traders are reducing longs or holding heavy net-shorts, downside breakdown risk increases significantly.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Institutional Guardrails</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs leading-5 text-muted">
            <p>
              Binance classifies Top Traders as the top 20% accounts by margin balance. This metric counts net positions per account, not raw leverage or off-exchange OTC hedges.
            </p>
            <p>
              Always cross-verify positioning shifts with Aggregated Taker CVD and Open Interest to confirm whether aggressive market buying or passive limit absorption is driving the skew.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
