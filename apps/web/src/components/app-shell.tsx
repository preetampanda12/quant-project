import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity, Archive, BarChart3, BookOpenText, Bot, BrainCircuit, CandlestickChart, ChevronRight,
  DatabaseZap, Flame, Gauge, Landmark, Menu, Newspaper, Radio, Settings2, Users, X,
} from 'lucide-react';
import { api, formatIst, formatNumber, type MarketCurrent } from '../services/api';
import { useUiStore } from '../stores/ui';
import { useLiveUpdates } from '../hooks/use-live-updates';
import { cn } from '../utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

const nav = [
  { to: '/', label: 'Overview', icon: BarChart3 },
  { to: '/live', label: 'Live Observation', icon: Radio },
  { to: '/open-interest', label: 'Open Interest', icon: Landmark },
  { to: '/cvd', label: 'CVD Analytics', icon: CandlestickChart },
  { to: '/funding', label: 'Funding Analytics', icon: Activity },
  { to: '/order-book', label: 'Order Book Analytics', icon: Gauge },
  { to: '/positioning', label: 'Smart Money Positioning', icon: Users },
  { to: '/liquidations', label: 'Liquidation Cascades', icon: Flame },
  { to: '/news', label: 'News Intelligence', icon: Newspaper },
  { to: '/history', label: 'Historical Sessions', icon: Archive },
  { to: '/reports', label: 'Daily Reports', icon: BookOpenText },
  { to: '/assistant', label: 'AI Research Assistant', icon: Bot },
  { to: '/health', label: 'Data Health & Settings', icon: Settings2 },
];

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 1_000); return () => clearInterval(timer); }, []);
  return now;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { sidebarOpen, setSidebarOpen } = useUiStore();
  const connected = useLiveUpdates();
  const now = useClock();
  const market = useQuery({ queryKey: ['market-current'], queryFn: () => api<MarketCurrent>('/market/current'), refetchInterval: 30_000, retry: 2 });
  const active = now.getUTCHours() < 12;
  return <div className="min-h-screen bg-background text-slate-200">
    {sidebarOpen && <button className="fixed inset-0 z-40 bg-black/70 lg:hidden" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
    <aside className={cn('fixed inset-y-0 left-0 z-50 flex w-[268px] flex-col border-r border-line bg-[#090d12] transition-transform lg:translate-x-0', sidebarOpen ? 'translate-x-0' : '-translate-x-full')}>
      <div className="flex h-16 items-center justify-between border-b border-line px-5">
        <NavLink to="/" className="flex items-center gap-3" onClick={() => setSidebarOpen(false)}>
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-accent/30 bg-accent/10"><BrainCircuit className="h-4 w-4 text-accent" /></div>
          <div><div className="text-xs font-bold tracking-wide text-slate-100">ETH SESSION</div><div className="text-[9px] font-semibold tracking-[.2em] text-muted">INTELLIGENCE</div></div>
        </NavLink>
        <Button className="lg:hidden" size="icon" variant="ghost" onClick={() => setSidebarOpen(false)}><X className="h-4 w-4" /></Button>
      </div>
      <div className="mx-4 mt-4 rounded-md border border-line bg-panel/70 p-3">
        <div className="flex items-center justify-between"><span className="data-label">ETHUSDT PERP</span><span className={cn('h-1.5 w-1.5 rounded-full', market.isSuccess ? 'bg-positive' : 'bg-warning animate-pulse-soft')} /></div>
        <div className="mono-value mt-2 text-lg font-semibold">{market.isLoading ? 'Loading…' : market.data?.price == null ? 'Unavailable' : `$${formatNumber(market.data.price, { minimumFractionDigits: 2 })}`}</div>
        <div className="mt-1 text-[10px] text-muted">Public Binance USDⓈ-M data</div>
      </div>
      <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Primary navigation">
        {nav.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setSidebarOpen(false)} className={({ isActive }) => cn('group flex items-center gap-3 rounded-md px-3 py-2.5 text-[13px] transition-colors', isActive ? 'bg-accent/10 text-slate-50' : 'text-muted hover:bg-panel hover:text-slate-200')}>
          {({ isActive }) => <><Icon className={cn('h-4 w-4', isActive ? 'text-accent' : 'text-slate-600 group-hover:text-slate-400')} /><span className="flex-1">{label}</span>{isActive && <ChevronRight className="h-3.5 w-3.5 text-accent" />}</>}
        </NavLink>)}
      </nav>
      <div className="border-t border-line p-4 text-[10px] leading-4 text-muted"><div className="mb-1 flex items-center gap-2 text-slate-400"><DatabaseZap className="h-3.5 w-3.5" /> Research only</div>No execution or investment advice.</div>
    </aside>
    <div className="lg:pl-[268px]">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-background/90 px-4 backdrop-blur-xl md:px-6">
        <div className="flex items-center gap-3"><Button className="lg:hidden" size="icon" variant="ghost" onClick={() => setSidebarOpen(true)}><Menu className="h-5 w-5" /></Button><div className="hidden items-center gap-2 text-xs sm:flex"><span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-positive' : 'bg-slate-600')} /><span className="text-muted">Asia Session Analysis Window</span><Badge className={active ? 'border-positive/25 text-positive' : ''}>{active ? 'Active' : 'Closed'}</Badge></div></div>
        <div className="flex items-center gap-3 text-xs text-muted"><span className="hidden font-mono md:block">IST {formatIst(now)}</span><span className={cn('flex items-center gap-1.5', connected ? 'text-positive' : 'text-warning')}><Activity className="h-3.5 w-3.5" />{connected ? 'Live' : 'Reconnecting'}</span></div>
      </header>
      <main className="terminal-grid min-h-[calc(100vh-4rem)] p-4 md:p-6 xl:p-8">{children}</main>
    </div>
  </div>;
}
