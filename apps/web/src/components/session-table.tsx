import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui/badge';
import { Progress } from './ui/progress';
import { dateKey, formatNumber, formatPercent, type SessionSummary } from '../services/api';
import { cn } from '../utils';

export function SessionTable({ sessions, compact = false, selected = [], onSelect }: { sessions: SessionSummary[]; compact?: boolean; selected?: string[]; onSelect?: (date: string) => void }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-xs">
    <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
      {onSelect && <th className="w-9 px-4 py-3" />}
      <th className="px-4 py-3 font-semibold">Session</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Close</th><th className="px-4 py-3 text-right font-semibold">Price Δ</th><th className="px-4 py-3 text-right font-semibold">OI Δ</th><th className="px-4 py-3 text-right font-semibold">Aggregated CVD</th><th className="px-4 py-3 text-right font-semibold">Funding</th>{!compact && <th className="px-4 py-3 text-right font-semibold">Whale L/S</th>}{!compact && <th className="px-4 py-3 text-right font-semibold">Liquidations</th>}<th className="px-4 py-3 font-semibold">Coverage</th>{!compact && <th className="px-4 py-3 text-right font-semibold">Source</th>}<th className="w-10" />
    </tr></thead>
    <tbody>{sessions.map((session) => { const date = dateKey(session.sessionDate); const totalLiq = (session.totalLongLiquidationUsd ?? 0) + (session.totalShortLiquidationUsd ?? 0); return <tr key={session.id} className="border-b border-line/70 text-slate-300 transition-colors last:border-0 hover:bg-panel/70">
      {onSelect && <td className="px-4 py-3"><input type="checkbox" checked={selected.includes(date)} onChange={() => onSelect(date)} aria-label={`Compare ${date}`} /></td>}
      <td className="mono-value px-4 py-3 font-medium text-slate-100">{date}</td>
      <td className="px-4 py-3"><Badge className={cn(session.status === 'COMPLETE' ? 'border-positive/25 text-positive' : session.status === 'FAILED' ? 'border-negative/25 text-negative' : 'border-warning/25 text-warning')}>{session.status}</Badge></td>
      <td className="mono-value px-4 py-3 text-right">{session.priceClose == null ? '—' : `$${formatNumber(session.priceClose)}`}</td>
      <td className={cn('mono-value px-4 py-3 text-right', (session.priceChangePercent ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>{formatPercent(session.priceChangePercent)}</td>
      <td className={cn('mono-value px-4 py-3 text-right', (session.oiChangePercent ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>{formatPercent(session.oiChangePercent)}</td>
      <td className={cn('mono-value px-4 py-3 text-right', (session.cumulativeDelta ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>{formatNumber(session.cumulativeDelta, { notation: 'compact' })}</td>
      <td className="mono-value px-4 py-3 text-right">{session.latestFundingRate == null ? '—' : formatPercent(session.latestFundingRate * 100, 4)}</td>
      {!compact && <td className="mono-value px-4 py-3 text-right text-slate-200">{session.topTraderLongShortRatio == null ? '—' : `${formatNumber(session.topTraderLongShortRatio, { maximumFractionDigits: 2 })}`}</td>}
      {!compact && <td className="mono-value px-4 py-3 text-right text-slate-200">{(session.totalLongLiquidationUsd == null && session.totalShortLiquidationUsd == null) ? '—' : `$${formatNumber(totalLiq, { notation: 'compact' })}`}</td>}
      <td className="px-4 py-3"><div className="flex min-w-24 items-center gap-2"><Progress value={session.completeness} /><span className="mono-value text-[10px]">{formatNumber(session.completeness)}%</span></div></td>
      {!compact && <td className="px-4 py-3 text-right text-muted">{session.sourceType}</td>}
      <td className="pr-4 text-right"><Link to={`/history?date=${date}`} aria-label={`Open ${date}`}><ArrowUpRight className="h-3.5 w-3.5 text-slate-600 hover:text-accent" /></Link></td>
    </tr>; })}</tbody>
  </table></div>;
}
