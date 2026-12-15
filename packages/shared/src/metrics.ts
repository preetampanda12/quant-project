import type {
  CandleObservation,
  ComparableSession,
  FundingObservation,
  LiquidationObservation,
  OiObservation,
  OrderBookObservation,
  PositioningObservation,
  TakerObservation,
} from './types.js';

export function finite(value: number): boolean {
  return Number.isFinite(value);
}

export function safePercent(change: number, base: number): number | null {
  return finite(change) && finite(base) && base !== 0 ? (change / base) * 100 : null;
}

export function coverage(valid: number, expected: number): number {
  if (!Number.isFinite(valid) || !Number.isFinite(expected) || expected <= 0) return 0;
  return Math.max(0, Math.min(100, (valid / expected) * 100));
}

export function openInterestMetrics(observations: OiObservation[], priceChangePercent?: number | null) {
  const valid = observations
    .filter((o) => finite(o.baseAsset) && finite(o.quoteValue))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  if (!valid.length) return null;
  const start = valid[0]!;
  const end = valid.at(-1)!;
  const change = end.baseAsset - start.baseAsset;
  const changeQuote = end.quoteValue - start.quoteValue;
  const pct = safePercent(change, start.baseAsset);
  const priceDirection = (priceChangePercent ?? 0) >= 0 ? 'Rising price' : 'Falling price';
  const oiDirection = change >= 0 ? 'rising OI' : 'falling OI';
  return {
    start: start.baseAsset,
    end: end.baseAsset,
    max: Math.max(...valid.map((o) => o.baseAsset)),
    min: Math.min(...valid.map((o) => o.baseAsset)),
    change,
    changeQuote,
    changePercent: pct,
    classification: `${priceDirection} / ${oiDirection}`,
    points: valid.map((o) => ({ timestamp: new Date(o.timestamp).toISOString(), value: o.baseAsset, quoteValue: o.quoteValue })),
  };
}

export function cumulativeVolumeDelta(observations: TakerObservation[]) {
  const valid = observations
    .filter((o) => finite(o.buyVolume) && finite(o.sellVolume) && o.buyVolume >= 0 && o.sellVolume >= 0)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  if (!valid.length) return null;
  let cvd = 0;
  let positiveDelta = 0;
  let negativeDelta = 0;
  let buy = 0;
  let sell = 0;
  const points = valid.map((o) => {
    const delta = o.buyVolume - o.sellVolume;
    buy += o.buyVolume;
    sell += o.sellVolume;
    cvd += delta;
    if (delta >= 0) positiveDelta += delta;
    else negativeDelta += delta;
    return { timestamp: new Date(o.timestamp).toISOString(), buy: o.buyVolume, sell: o.sellVolume, delta, cvd };
  });
  const total = buy + sell;
  return {
    totalBuy: buy,
    totalSell: sell,
    cumulativeDelta: cvd,
    positiveDelta,
    negativeDelta,
    normalizedDelta: total === 0 ? null : cvd / total,
    trend: cvd > 0 ? 'POSITIVE' : cvd < 0 ? 'NEGATIVE' : 'FLAT',
    points,
  };
}

export function fundingMetrics(observations: FundingObservation[]) {
  const valid = observations
    .filter((o) => finite(o.rate))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  if (!valid.length) return null;
  const rates = valid.map((o) => o.rate);
  return {
    latest: rates.at(-1)!,
    average: rates.reduce((sum, rate) => sum + rate, 0) / rates.length,
    positiveCount: rates.filter((rate) => rate > 0).length,
    negativeCount: rates.filter((rate) => rate < 0).length,
    changes: rates.slice(1).map((rate, index) => rate - rates[index]!),
    events: valid.map((o) => ({ timestamp: new Date(o.timestamp).toISOString(), rate: o.rate })),
  };
}

export function orderBookImbalance(bids: Array<[number, number]>, asks: Array<[number, number]>) {
  const bidNotional = bids.reduce((sum, [price, quantity]) => sum + price * quantity, 0);
  const askNotional = asks.reduce((sum, [price, quantity]) => sum + price * quantity, 0);
  const denominator = bidNotional + askNotional;
  return { bidNotional, askNotional, imbalance: denominator === 0 ? null : (bidNotional - askNotional) / denominator };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function orderBookSessionMetrics(observations: OrderBookObservation[], expected: number) {
  const valid = observations
    .map((o) => ({ ...o, imbalance: o.imbalance ?? orderBookImbalance([[1, o.bidNotional]], [[1, o.askNotional]]).imbalance }))
    .filter((o) => finite(o.bidNotional) && finite(o.askNotional) && o.imbalance !== null && finite(o.imbalance));
  if (!valid.length) return null;
  const imbalances = valid.map((o) => o.imbalance as number);
  return {
    average: imbalances.reduce((sum, value) => sum + value, 0) / imbalances.length,
    median: median(imbalances),
    max: Math.max(...imbalances),
    min: Math.min(...imbalances),
    latest: imbalances.at(-1)!,
    sampleCount: imbalances.length,
    coveragePercent: coverage(imbalances.length, expected),
  };
}

export function priceMetrics(candles: CandleObservation[]) {
  const valid = candles
    .filter((c) => [c.open, c.high, c.low, c.close].every(finite))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  if (!valid.length) return null;
  const open = valid[0]!.open;
  const close = valid.at(-1)!.close;
  const high = Math.max(...valid.map((c) => c.high));
  const low = Math.min(...valid.map((c) => c.low));
  return {
    open,
    high,
    low,
    close,
    changePercent: safePercent(close - open, open),
    rangePercent: safePercent(high - low, open),
    closeLocation: high === low ? null : (close - low) / (high - low),
  };
}

export function percentileRank(value: number, historical: number[]): number | null {
  const valid = historical.filter(finite);
  if (!finite(value) || !valid.length) return null;
  const below = valid.filter((candidate) => candidate < value).length;
  const equal = valid.filter((candidate) => candidate === value).length;
  return ((below + equal * 0.5) / valid.length) * 100;
}

const featureKeys = ['priceRangePercent', 'closeLocation', 'oiChangePercent', 'normalizedDelta', 'obiAverage'] as const;

export function nearestSessions(current: ComparableSession, historical: ComparableSession[], limit = 5) {
  const pool = historical.filter((session) => session.id !== current.id);
  const stats = Object.fromEntries(featureKeys.map((key) => {
    const values = [current, ...pool].map((s) => s[key]).filter((v): v is number => v !== null && finite(v));
    const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(values.length, 1);
    return [key, { mean, std: Math.sqrt(variance) || 1 }];
  })) as Record<(typeof featureKeys)[number], { mean: number; std: number }>;

  return pool.map((candidate) => {
    const comparable = featureKeys.filter((key) => current[key] !== null && candidate[key] !== null);
    if (comparable.length < 3) return null;
    const distance = Math.sqrt(comparable.reduce((sum, key) => {
      const delta = ((current[key] as number) - (candidate[key] as number)) / stats[key].std;
      return sum + delta ** 2;
    }, 0) / comparable.length);
    return { id: candidate.id, sessionDate: candidate.sessionDate, distance, comparableFeatures: comparable };
  }).filter((result): result is NonNullable<typeof result> => result !== null)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}

export function positioningMetrics(observations: PositioningObservation[]) {
  const valid = observations
    .filter((o) => finite(o.topLongRatio) && finite(o.topShortRatio))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  if (!valid.length) return null;
  const start = valid[0]!;
  const end = valid.at(-1)!;

  const topLongEnd = end.topLongRatio;
  const topShortEnd = end.topShortRatio;
  const topLongShortRatio = end.topLongShortRatio;
  const globalLongEnd = end.globalLongRatio ?? null;
  const globalShortEnd = end.globalShortRatio ?? null;
  const globalLongShortRatio = end.globalLongShortRatio ?? null;

  const smartMoneyDivergence = globalLongShortRatio !== null && topLongShortRatio !== null
    ? topLongShortRatio - globalLongShortRatio
    : null;

  let bias: string;
  if (topLongShortRatio > 1.2 && (globalLongShortRatio === null || globalLongShortRatio < 1.0)) {
    bias = 'Whales Net-Long / Retail Net-Short (Bullish Squeeze Favor)';
  } else if (topLongShortRatio < 0.8 && (globalLongShortRatio === null || globalLongShortRatio > 1.0)) {
    bias = 'Whales Net-Short / Retail Net-Long (Bearish Trap Risk)';
  } else if (topLongShortRatio > 1.0) {
    bias = 'Whales Long Leaning';
  } else if (topLongShortRatio < 1.0) {
    bias = 'Whales Short Leaning';
  } else {
    bias = 'Balanced';
  }

  return {
    topLongStart: start.topLongRatio,
    topLongEnd,
    topShortEnd,
    topLongShortRatio,
    globalLongEnd,
    globalShortEnd,
    globalLongShortRatio,
    smartMoneyDivergence,
    bias,
    points: valid.map((o) => ({
      timestamp: new Date(o.timestamp).toISOString(),
      topLongRatio: o.topLongRatio,
      topShortRatio: o.topShortRatio,
      topLongShortRatio: o.topLongShortRatio,
      globalLongRatio: o.globalLongRatio ?? null,
      globalShortRatio: o.globalShortRatio ?? null,
      globalLongShortRatio: o.globalLongShortRatio ?? null,
      divergence: o.globalLongShortRatio != null ? o.topLongShortRatio - o.globalLongShortRatio : null,
    })),
  };
}

export function liquidationMetrics(observations: LiquidationObservation[]) {
  const valid = observations
    .filter((o) => finite(o.notionalUsd) && o.notionalUsd > 0)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  let totalLongUsd = 0;
  let totalShortUsd = 0;
  let maxLiquidationUsd = 0;
  let maxEvent: LiquidationObservation | null = null;

  valid.forEach((o) => {
    if (o.liquidatedSide === 'LONG' || o.side === 'SELL') {
      totalLongUsd += o.notionalUsd;
    } else {
      totalShortUsd += o.notionalUsd;
    }
    if (o.notionalUsd > maxLiquidationUsd) {
      maxLiquidationUsd = o.notionalUsd;
      maxEvent = o;
    }
  });

  const totalUsd = totalLongUsd + totalShortUsd;
  const netUsd = totalLongUsd - totalShortUsd;
  return {
    totalLongUsd,
    totalShortUsd,
    totalUsd,
    netUsd,
    eventCount: valid.length,
    dominantSide: totalLongUsd > totalShortUsd ? 'LONG_SQUEEZED' : totalShortUsd > totalLongUsd ? 'SHORT_SQUEEZED' : 'BALANCED',
    maxEvent,
    events: valid.map((o) => ({
      timestamp: new Date(o.timestamp).toISOString(),
      side: o.side,
      liquidatedSide: o.liquidatedSide,
      price: o.price,
      quantity: o.quantity,
      notionalUsd: o.notionalUsd,
    })),
  };
}

