import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { api, dateKey, type SessionSummary } from '../services/api';
import { useUiStore } from '../stores/ui';

export function SessionSelector() {
  const { selectedDate, setSelectedDate } = useUiStore();
  const { data = [] } = useQuery({ queryKey: ['sessions', 'selector'], queryFn: () => api<SessionSummary[]>('/sessions/recent?limit=100') });
  return <label className="flex h-9 items-center gap-2 rounded-md border border-line bg-panel px-3 text-xs text-muted">
    <CalendarDays className="h-3.5 w-3.5" />
    <select className="min-w-32 bg-transparent text-slate-200 outline-none" value={selectedDate ?? ''} onChange={(event) => setSelectedDate(event.target.value || null)} aria-label="Observation session">
      <option value="">Latest session</option>
      {data.map((session) => <option key={session.id} value={dateKey(session.sessionDate)}>{dateKey(session.sessionDate)}</option>)}
    </select>
  </label>;
}
