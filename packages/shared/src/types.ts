export const OBSERVATION_WINDOW_NAME = 'ASIA_EUROPE_OBSERVATION_WINDOW' as const;
export const OBSERVATION_WINDOW_LABEL = 'Asia Session Analysis Window' as const;
export const MARKET_SYMBOL = 'ETHUSDT' as const;
export const EXPECTED_FIVE_MINUTE_INTERVALS = 144;
export const EXPECTED_ORDER_BOOK_SNAPSHOTS = 720;

export type SessionStatus = 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE' | 'PROCESSING' | 'FAILED';
export type ReportStatus = 'PENDING' | 'GENERATING' | 'PUBLISHED' | 'DELAYED' | 'FAILED';

export interface TimePoint {
  timestamp: string;
  value: number | null;
}

export interface SessionWindow {
  sessionDate: string;
  start: Date;
  end: Date;
  deadline: Date;
}

export interface OiObservation {
  timestamp: Date | string | number;
  baseAsset: number;
  quoteValue: number;
}

export interface TakerObservation {
  timestamp: Date | string | number;
  buyVolume: number;
  sellVolume: number;
}

export interface FundingObservation {
  timestamp: Date | string | number;
  rate: number;
}

export interface OrderBookObservation {
  timestamp: Date | string | number;
  bidNotional: number;
  askNotional: number;
  imbalance?: number | null;
}

export interface CandleObservation {
  timestamp: Date | string | number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface ComparableSession {
  id: string;
  sessionDate: string;
  priceRangePercent: number | null;
  closeLocation: number | null;
  oiChangePercent: number | null;
  normalizedDelta: number | null;
  obiAverage: number | null;
}

export interface PositioningObservation {
  timestamp: Date | string | number;
  topLongRatio: number;
  topShortRatio: number;
  topLongShortRatio: number;
  globalLongRatio?: number | null;
  globalShortRatio?: number | null;
  globalLongShortRatio?: number | null;
}

export interface LiquidationObservation {
  timestamp: Date | string | number;
  side: string;
  liquidatedSide: string;
  price: number;
  quantity: number;
  notionalUsd: number;
}

