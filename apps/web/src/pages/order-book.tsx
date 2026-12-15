import { useQuery } from '@tanstack/react-query';
import { BookOpen, Layers3, Scale, Waves } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { SessionSelector } from '../components/session-selector';
import { MetricCard } from '../components/metric-card';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState, LoadingState } from '../components/data-state';
import { ImbalanceChart } from '../charts/market-charts';
import { api, formatIst, formatNumber, type SessionSummary } from '../services/api';
import { useUiStore } from '../stores/ui';
import { cn } from '../utils';

interface OrderBookResponse { date:string;summary:SessionSummary|null;snapshots:Array<{id:string;timestamp:string;bidNotional:number;askNotional:number;imbalance:number|null;depthLevels:number}>;unavailableReason:string|null }

export function OrderBookPage() {
  const selected=useUiStore((s)=>s.selectedDate);
  const query=useQuery({queryKey:['analytics-orderbook',selected],queryFn:()=>api<OrderBookResponse>(`/analytics/orderbook${selected?`?date=${selected}`:''}`)});
  const summary=query.data?.summary; const latest=query.data?.snapshots.at(-1);
  const position=latest?.imbalance==null?50:(latest.imbalance+1)*50;
  return <><PageHeader eyebrow="Metric 04" title="Order book analytics" description="Top-level visible bid/ask notional from genuine live snapshots. Liquidity can change rapidly, and visible orders do not guarantee execution." action={<SessionSelector/>}/>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Latest imbalance" value={latest?.imbalance==null?'Unavailable':formatNumber(latest.imbalance,{maximumFractionDigits:4})} detail={latest?formatIst(latest.timestamp,true):'No live snapshot'} icon={Scale} tone={(latest?.imbalance??0)>=0?'positive':'negative'} loading={query.isLoading}/><MetricCard label="Session average" value={summary?.obiAverage==null?'Unavailable':formatNumber(summary.obiAverage,{maximumFractionDigits:4})} icon={Waves} loading={query.isLoading}/><MetricCard label="Snapshots" value={String(summary?.obiSampleCount??0)} detail={summary?.obiCoverage==null?'Coverage unavailable':`${formatNumber(summary.obiCoverage)}% coverage`} icon={Layers3} loading={query.isLoading}/><MetricCard label="Depth levels" value={latest?String(latest.depthLevels):'Unavailable'} detail="Each side of book" icon={BookOpen} loading={query.isLoading}/></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_.7fr]"><Card><CardHeader><CardTitle>Observed imbalance through session</CardTitle></CardHeader><CardContent>{query.isLoading?<LoadingState/>:query.data?.snapshots.length?<ImbalanceChart data={query.data.snapshots}/>:<EmptyState detail={query.data?.unavailableReason??'No order-book snapshots are stored.'}/>}</CardContent></Card><Card><CardHeader><CardTitle>Latest notional balance</CardTitle></CardHeader><CardContent>{latest?<><div className="relative mt-4 h-3 overflow-hidden rounded-full bg-gradient-to-r from-negative via-slate-700 to-positive"><span className="absolute top-1/2 h-5 w-1 -translate-y-1/2 rounded bg-white shadow" style={{left:`calc(${Math.max(1,Math.min(99,position))}% - 2px)`}}/></div><div className="mt-3 flex justify-between text-[10px] uppercase tracking-wider text-muted"><span>Ask-heavy −1</span><span>Balanced</span><span>Bid-heavy +1</span></div><div className="mt-7 space-y-3"><Notional label="Bid notional" value={Number(latest.bidNotional)} tone="text-positive"/><Notional label="Ask notional" value={Number(latest.askNotional)} tone="text-negative"/></div></>:<EmptyState detail="Live collection must be active before this measure exists."/>}</CardContent></Card></div>
    <p className="mt-4 rounded-md border border-warning/20 bg-warning/5 px-4 py-3 text-xs text-warning">Historical order book data unavailable — live collection begins after system activation. The free depth endpoint does not provide a downloadable 20-day archive.</p>
  </>;
}
function Notional({label,value,tone}:{label:string;value:number;tone:string}){return <div className="flex items-center justify-between border-b border-line py-2"><span className="text-xs text-muted">{label}</span><span className={cn('mono-value text-sm',tone)}>{formatNumber(value,{style:'currency',currency:'USD',notation:'compact'})}</span></div>}
