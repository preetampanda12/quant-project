import type { SessionWindow } from '@esi/shared';

export interface SeriesAudit {
  expectedCount: number;
  validCount: number;
  missingCount: number;
  duplicateTimestamps: string[];
  outsideWindowTimestamps: string[];
  misalignedTimestamps: string[];
  chronologicallyOrdered: boolean;
  valid: boolean;
}

export function isAlignedInterval(timestamp: number, window: SessionWindow, intervalMs = 300_000) {
  return timestamp >= window.start.getTime()
    && timestamp < window.end.getTime()
    && (timestamp - window.start.getTime()) % intervalMs === 0;
}

export function auditIntervalSeries(timestamps: number[], window: SessionWindow, intervalMs = 300_000): SeriesAudit {
  const expectedCount = Math.floor((window.end.getTime() - window.start.getTime()) / intervalMs);
  const outside = timestamps.filter((timestamp) => timestamp < window.start.getTime() || timestamp >= window.end.getTime());
  const inside = timestamps.filter((timestamp) => timestamp >= window.start.getTime() && timestamp < window.end.getTime());
  const misaligned = inside.filter((timestamp) => (timestamp - window.start.getTime()) % intervalMs !== 0);
  const counts = new Map<number, number>();
  inside.forEach((timestamp) => counts.set(timestamp, (counts.get(timestamp) ?? 0) + 1));
  const duplicates = [...counts].filter(([, count]) => count > 1).map(([timestamp]) => timestamp);
  const validUnique = [...counts.keys()].filter((timestamp) => !misaligned.includes(timestamp));
  const chronologicallyOrdered = timestamps.every((timestamp, index) => index === 0 || timestamp >= timestamps[index - 1]!);
  return {
    expectedCount,
    validCount: validUnique.length,
    missingCount: Math.max(0, expectedCount - validUnique.length),
    duplicateTimestamps: duplicates.map((timestamp) => new Date(timestamp).toISOString()),
    outsideWindowTimestamps: outside.map((timestamp) => new Date(timestamp).toISOString()),
    misalignedTimestamps: misaligned.map((timestamp) => new Date(timestamp).toISOString()),
    chronologicallyOrdered,
    valid: outside.length === 0 && misaligned.length === 0 && duplicates.length === 0 && chronologicallyOrdered,
  };
}
