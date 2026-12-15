import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { EmptyState, LoadingState } from '../components/data-state';
import { MarkdownContent } from '../components/markdown-content';
import { api, dateKey, formatIst } from '../services/api';

interface Report {
  id: string;
  publishedAt: string | null;
  deadline: string;
  groqModel: string;
  summary: string | null;
  structuredAnalysis: Record<string, string> | null;
  missingDataWarnings: string[];
  status: string;
  failureReason: string | null;
  session: { sessionDate: string; status: string; completeness: number };
}

const labels: Record<string, string> = {
  marketOverview: '1. Market Overview',
  openInterestAnalysis: '2. Open Interest Analysis',
  cvdAnalysis: '3. CVD Analysis',
  fundingRateAnalysis: '4. Funding Rate Analysis',
  orderBookAnalysis: '5. Order Book Analysis',
  positioningAnalysis: '6. Top Trader & Retail Positioning (Smart Money Divergence)',
  liquidationAnalysis: '7. Forced Liquidations & Cascade Risk',
  historicalComparison: '8. Historical Comparison',
  crossMetricRelationships: '9. Cross-Metric Relationships',
  unusualMarketBehavior: '10. Unusual Market Behavior',
  uncertaintyAndDataQuality: '11. Uncertainty and Data Quality',
  finalMarketResearchSummary: '12. Final Market Research Summary',
};

export function ReportsPage() {
  const query = useQuery({ queryKey: ['reports'], queryFn: () => api<Report[]>('/reports') });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const report = useMemo(() => query.data?.find((r) => r.id === selectedId) ?? query.data?.[0], [query.data, selectedId]);

  const download = () => {
    if (!report) return;
    const body = Object.entries(report.structuredAnalysis ?? {})
      .map(([k, v]) => `## ${labels[k] ?? k}\n\n${v}`)
      .join('\n\n');
    const url = URL.createObjectURL(
      new Blob([`# ETH Session Intelligence — ${dateKey(report.session.sessionDate)}\n\n${body}`], { type: 'text/markdown' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `eth-report-${dateKey(report.session.sessionDate)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        eyebrow="AI research archive"
        title="Daily reports"
        description="Groq interprets deterministic database metrics after session reconciliation. Quantitative authority remains in tested TypeScript calculations."
        action={
          <Button variant="outline" disabled={!report || report.status !== 'PUBLISHED'} onClick={download}>
            <Download className="h-4 w-4" />
            Export report
          </Button>
        }
      />
      {query.isLoading ? (
        <LoadingState />
      ) : !query.data?.length ? (
        <EmptyState detail="No report record exists yet. Reports are scheduled after session finalization and require a backend GROQ_API_KEY." />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Archive</CardTitle>
            </CardHeader>
            <div>
              {query.data.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full border-b border-line px-4 py-4 text-left transition-colors last:border-0 ${
                    report?.id === item.id ? 'bg-accent/10' : 'hover:bg-panel'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="mono-value text-sm">{dateKey(item.session.sessionDate)}</span>
                    <Badge className={item.status === 'PUBLISHED' ? 'text-positive' : 'text-warning'}>
                      {item.status}
                    </Badge>
                  </div>
                  <div className="mt-2 text-[11px] text-muted">
                    {item.publishedAt ? formatIst(item.publishedAt, true) : item.failureReason ?? 'Pending generation'}
                  </div>
                </button>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>{report ? `Session report · ${dateKey(report.session.sessionDate)}` : 'Report'}</CardTitle>
                <p className="mt-1 text-xs text-muted">
                  Model {report?.groqModel ?? '—'} · deadline {report ? formatIst(report.deadline, true) : '—'}
                </p>
              </div>
              <FileText className="h-5 w-5 text-slate-600" />
            </CardHeader>
            <CardContent>
              {report?.structuredAnalysis ? (
                <article className="space-y-7">
                  {Object.entries(report.structuredAnalysis).map(([key, value]) => (
                    <section key={key}>
                      <h2 className="mb-2 text-sm font-semibold text-slate-100">{labels[key] ?? key}</h2>
                      <MarkdownContent content={value} />
                    </section>
                  ))}
                </article>
              ) : (
                <EmptyState detail={report?.failureReason ?? 'This report has not been published.'} />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
