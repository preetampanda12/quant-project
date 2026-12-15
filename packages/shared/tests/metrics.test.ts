import { describe, expect, it } from 'vitest';
import {
  coverage,
  cumulativeVolumeDelta,
  fundingMetrics,
  latestCompletedSessionWindows,
  openInterestMetrics,
  orderBookImbalance,
  percentileRank,
  priceMetrics,
  sessionWindowForDate,
} from '../src/index.js';

describe('deterministic research metrics', () => {
  it('calculates OI change with consistent units', () => {
    const result = openInterestMetrics([
      { timestamp: 1, baseAsset: 100, quoteValue: 200_000 },
      { timestamp: 2, baseAsset: 110, quoteValue: 231_000 },
    ], 2);
    expect(result).toMatchObject({ change: 10, changeQuote: 31_000, changePercent: 10, classification: 'Rising price / rising OI' });
  });

  it('returns null percentage for zero starting OI', () => {
    expect(openInterestMetrics([
      { timestamp: 1, baseAsset: 0, quoteValue: 0 },
      { timestamp: 2, baseAsset: 10, quoteValue: 10 },
    ])?.changePercent).toBeNull();
  });

  it('resets and aggregates CVD from taker volume', () => {
    const result = cumulativeVolumeDelta([
      { timestamp: 1, buyVolume: 10, sellVolume: 7 },
      { timestamp: 2, buyVolume: 5, sellVolume: 9 },
    ]);
    expect(result?.cumulativeDelta).toBe(-1);
    expect(result?.normalizedDelta).toBeCloseTo(-1 / 31);
    expect(result?.points.map((point) => point.cvd)).toEqual([3, -1]);
  });

  it('preserves event-driven funding observations', () => {
    const result = fundingMetrics([{ timestamp: 1, rate: 0.0001 }, { timestamp: 2, rate: -0.0002 }]);
    expect(result).toMatchObject({ latest: -0.0002, positiveCount: 1, negativeCount: 1 });
    expect(result?.changes[0]).toBeCloseTo(-0.0003);
  });

  it('calculates notional OBI and handles empty depth', () => {
    expect(orderBookImbalance([[2000, 2]], [[2000, 1]])).toMatchObject({ bidNotional: 4000, askNotional: 2000, imbalance: 1 / 3 });
    expect(orderBookImbalance([], []).imbalance).toBeNull();
  });

  it('calculates range and handles a zero range', () => {
    expect(priceMetrics([{ timestamp: 1, open: 100, high: 110, low: 90, close: 105 }])).toMatchObject({ rangePercent: 20, closeLocation: 0.75 });
    expect(priceMetrics([{ timestamp: 1, open: 100, high: 100, low: 100, close: 100 }])?.closeLocation).toBeNull();
  });

  it('calculates bounded coverage and percentile rank', () => {
    expect(coverage(72, 144)).toBe(50);
    expect(coverage(200, 144)).toBe(100);
    expect(percentileRank(2, [1, 2, 3])).toBe(50);
  });
});

describe('Asia/Kolkata session boundaries', () => {
  it('maps 05:30–17:30 IST to 00:00–12:00 UTC', () => {
    const window = sessionWindowForDate('2026-10-19');
    expect(window.start.toISOString()).toBe('2026-10-19T00:00:00.000Z');
    expect(window.end.toISOString()).toBe('2026-10-19T12:00:00.000Z');
    expect(window.deadline.toISOString()).toBe('2026-10-19T12:15:00.000Z');
  });

  it('returns only completed windows', () => {
    const beforeClose = latestCompletedSessionWindows(1, new Date('2026-10-19T11:59:00Z'))[0]!;
    const afterClose = latestCompletedSessionWindows(1, new Date('2026-10-19T12:01:00Z'))[0]!;
    expect(beforeClose.sessionDate).toBe('2026-10-18');
    expect(afterClose.sessionDate).toBe('2026-10-19');
  });
});
