import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { streamUrl } from '../services/api';

export function useLiveUpdates() {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const source = new EventSource(streamUrl());
    const refresh = () => { setConnected(true); void client.invalidateQueries(); };
    source.onopen = () => setConnected(true);
    source.addEventListener('connected', () => setConnected(true));
    source.addEventListener('market-update', refresh);
    source.addEventListener('session-update', refresh);
    source.addEventListener('report-update', refresh);
    source.onerror = () => setConnected(false);
    return () => source.close();
  }, [client]);
  return connected;
}
