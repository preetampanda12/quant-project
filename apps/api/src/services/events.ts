import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

export type LiveEvent = { type: 'market-update' | 'session-update' | 'report-update' | 'health-update'; at: string; data?: unknown };

export function publishEvent(event: Omit<LiveEvent, 'at'>) {
  emitter.emit('event', { ...event, at: new Date().toISOString() } satisfies LiveEvent);
}

export function subscribe(listener: (event: LiveEvent) => void) {
  emitter.on('event', listener);
  return () => emitter.off('event', listener);
}
