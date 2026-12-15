const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message: string, public status: number, public payload?: unknown) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(payload?.error || `Request failed (${response.status})`, response.status, payload);
  return payload as T;
}

export function streamUrl() { return `${API_BASE}/api/stream`; }

export interface SessionSummary {
  id: string; sessionDate: string; windowStart: string; windowEnd: string; status: string; sourceType: string;
  priceOpen: number | null; priceHigh: number | null; priceLow: number | null; priceClose: number | null;
  priceChangePercent: number | null; priceRangePercent: number | null; closeLocation: number | null;
  oiStart: number | null; oiEnd: number | null; oiChange: number | null; oiChangeQuote: number | null; oiChangePercent: number | null; oiPriceClassification: string | null;
  totalTakerBuy: number | null; totalTakerSell: number | null; cumulativeDelta: number | null; normalizedDelta: number | null;
  latestFundingRate: number | null; averageFundingRate: number | null; fundingEventCount: number;
  obiAverage: number | null; obiLatest: number | null; obiSampleCount: number; obiCoverage: number | null;
  topTraderLongEnd: number | null; topTraderShortEnd: number | null; topTraderLongShortRatio: number | null;
  globalLongEnd: number | null; globalShortEnd: number | null; globalLongShortRatio: number | null; smartMoneyDivergence: number | null;
  totalLongLiquidationUsd: number | null; totalShortLiquidationUsd: number | null; netLiquidationUsd: number | null; liquidationEventCount: number;
  candleCoverage: number; oiCoverage: number; takerCoverage: number; completeness: number; validity: number;
  statisticalConfidence: string; missingData: string[]; historicalRanks?: Record<string, number | null>; similarSessions?: Array<{sessionDate: string; distance: number}>;
  aiReports?: Array<{ status: string; publishedAt: string | null }>;
}

export interface PositioningData {
  date: string;
  summary: SessionSummary | null;
  metrics: {
    topLongStart: number;
    topLongEnd: number;
    topShortEnd: number;
    topLongShortRatio: number;
    globalLongEnd: number | null;
    globalShortEnd: number | null;
    globalLongShortRatio: number | null;
    smartMoneyDivergence: number | null;
    bias: string;
    points: Array<{
      timestamp: string;
      topLongRatio: number;
      topShortRatio: number;
      topLongShortRatio: number;
      globalLongRatio: number | null;
      globalShortRatio: number | null;
      globalLongShortRatio: number | null;
      divergence: number | null;
    }>;
  } | null;
  prices: Array<{ openTime: string; close: number }>;
}

export interface LiquidationData {
  date: string;
  summary: SessionSummary | null;
  streamStatus: {
    connected: boolean;
    lastHeartbeatAt: string | null;
    lastExchangeMessageAt: string | null;
    lastError: string | null;
    metadata: Record<string, unknown> | null;
  };
  metrics: {
    totalLongUsd: number;
    totalShortUsd: number;
    totalUsd: number;
    netUsd: number;
    eventCount: number;
    dominantSide: string;
    events: Array<{
      timestamp: string;
      side: 'BUY' | 'SELL';
      liquidatedSide: 'LONG' | 'SHORT';
      price: number;
      quantity: number;
      notionalUsd: number;
    }>;
  } | null;
}

export interface MarketCurrent {
  symbol: string; price: number | null; indexPrice: number | null; indicativeFundingRate: number | null;
  currentOpenInterest: number | null; exchangeTime: string | null; nextFundingTime: string | null;
  orderBook: { timestamp: string; bidNotional: number; askNotional: number; imbalance: number | null } | null;
  warnings: string[];
}

export function dateKey(value: string) { return value.slice(0, 10); }
export function formatNumber(value: number | null | undefined, options?: Intl.NumberFormatOptions) {
  return value === null || value === undefined || !Number.isFinite(value) ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, ...options }).format(value);
}
export function formatPercent(value: number | null | undefined, digits = 2) {
  return value === null || value === undefined || !Number.isFinite(value) ? '—' : `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}
export function formatIst(value: string | Date | null | undefined, includeDate = false) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...(includeDate ? { dateStyle: 'medium' } : {}), timeStyle: 'medium' }).format(new Date(value));
}
