import { describe, expect, it } from 'vitest';
import { sessionWindowForDate } from '@esi/shared';
import { auditIntervalSeries, isAlignedInterval } from '../src/validators/data-quality.js';

describe('data-quality interval auditing', () => {
  const window = sessionWindowForDate('2026-10-19');

  it('detects missing, duplicate, misaligned, outside, and unordered timestamps', () => {
    const start = window.start.getTime();
    const audit = auditIntervalSeries([start + 300_000, start, start, start + 12_345, window.end.getTime()], window);
    expect(audit.valid).toBe(false);
    expect(audit.chronologicallyOrdered).toBe(false);
    expect(audit.duplicateTimestamps).toHaveLength(1);
    expect(audit.misalignedTimestamps).toHaveLength(1);
    expect(audit.outsideWindowTimestamps).toHaveLength(1);
    expect(audit.missingCount).toBe(142);
  });

  it('accepts exact five-minute boundaries and rejects drift', () => {
    expect(isAlignedInterval(window.start.getTime() + 600_000, window)).toBe(true);
    expect(isAlignedInterval(window.start.getTime() + 600_001, window)).toBe(false);
  });
});
