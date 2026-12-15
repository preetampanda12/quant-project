import type { SessionWindow } from './types.js';

const DAY_MS = 86_400_000;

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function sessionWindowForDate(sessionDate: string): SessionWindow {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) throw new Error('Session date must use YYYY-MM-DD');
  const start = new Date(`${sessionDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime())) throw new Error('Invalid session date');
  return {
    sessionDate,
    start,
    end: new Date(start.getTime() + 12 * 60 * 60 * 1000),
    deadline: new Date(start.getTime() + 12 * 60 * 60 * 1000 + 15 * 60 * 1000),
  };
}

export function latestCompletedSessionWindows(count: number, now = new Date()): SessionWindow[] {
  if (!Number.isInteger(count) || count < 1) throw new Error('Count must be a positive integer');
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const latestStart = now.getTime() >= utcMidnight + 12 * 60 * 60 * 1000 ? utcMidnight : utcMidnight - DAY_MS;
  return Array.from({ length: count }, (_, index) =>
    sessionWindowForDate(dateKey(new Date(latestStart - index * DAY_MS))),
  ).reverse();
}

export function currentSessionWindow(now = new Date()): SessionWindow {
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = now.getTime() < utcMidnight ? utcMidnight - DAY_MS : utcMidnight;
  return sessionWindowForDate(dateKey(new Date(start)));
}

export function isObservationWindowActive(now = new Date()): boolean {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return utcMinutes >= 0 && utcMinutes < 12 * 60;
}

export function expectedIntervalTimestamps(window: SessionWindow, intervalMinutes = 5): number[] {
  const step = intervalMinutes * 60_000;
  const values: number[] = [];
  for (let cursor = window.start.getTime(); cursor < window.end.getTime(); cursor += step) values.push(cursor);
  return values;
}
