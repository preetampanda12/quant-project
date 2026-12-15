import { z } from 'zod';
import { config } from '../../config.js';
import {
  currentOpenInterestSchema,
  depthSchema,
  fundingHistorySchema,
  klineSchema,
  openInterestHistorySchema,
  premiumIndexSchema,
  takerVolumeSchema,
  topTraderRatioSchema,
} from './schemas.js';

export class BinanceApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly retryable: boolean) {
    super(message);
    this.name = 'BinanceApiError';
  }
}

type FetchLike = typeof fetch;

export class BinanceClient {
  constructor(
    private readonly baseUrl = config.BINANCE_FUTURES_BASE_URL,
    private readonly fetcher: FetchLike = fetch,
    private readonly maxRetries = 4,
    private readonly timeoutMs = 10_000,
  ) {}

  private async request<T>(path: string, parameters: Record<string, string | number | undefined>, schema: z.ZodType<T>): Promise<T> {
    const url = new URL(path, this.baseUrl);
    for (const [key, value] of Object.entries(parameters)) if (value !== undefined) url.searchParams.set(key, String(value));

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await this.fetcher(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
        if (!response.ok) {
          const body = (await response.text()).slice(0, 500);
          const retryable = response.status === 429 || response.status >= 500;
          const restriction = response.status === 418 ? ' Binance access is restricted or the IP is temporarily banned; no bypass will be attempted.' : '';
          const error = new BinanceApiError(`Binance ${response.status}: ${body}${restriction}`, response.status, retryable);
          if (!retryable || attempt === this.maxRetries) throw error;
          const retryAfter = Number(response.headers.get('retry-after')) * 1000;
          await this.delay(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : this.backoff(attempt));
          continue;
        }
        const payload: unknown = await response.json();
        return schema.parse(payload);
      } catch (error) {
        lastError = error;
        if (error instanceof BinanceApiError && !error.retryable) throw error;
        if (error instanceof z.ZodError) throw new BinanceApiError(`Binance response validation failed: ${error.message}`, 502, false);
        if (attempt === this.maxRetries) break;
        await this.delay(this.backoff(attempt));
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Binance request failed');
  }

  private backoff(attempt: number) {
    return Math.min(8_000, 300 * 2 ** attempt + Math.floor(Math.random() * 250));
  }

  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getKlines(startTime: number, endTime: number, limit = 1500) {
    return this.request('/fapi/v1/klines', { symbol: config.MARKET_SYMBOL, interval: '5m', startTime, endTime, limit }, klineSchema);
  }

  getOpenInterestHistory(startTime: number, endTime: number, limit = 500) {
    return this.request('/futures/data/openInterestHist', { symbol: config.MARKET_SYMBOL, period: '5m', startTime, endTime, limit }, openInterestHistorySchema);
  }

  getCurrentOpenInterest() {
    return this.request('/fapi/v1/openInterest', { symbol: config.MARKET_SYMBOL }, currentOpenInterestSchema);
  }

  getTakerVolume(startTime: number, endTime: number, limit = 500) {
    return this.request('/futures/data/takerlongshortRatio', { symbol: config.MARKET_SYMBOL, period: '5m', startTime, endTime, limit }, takerVolumeSchema);
  }

  getFundingHistory(startTime: number, endTime: number, limit = 1000) {
    return this.request('/fapi/v1/fundingRate', { symbol: config.MARKET_SYMBOL, startTime, endTime, limit }, fundingHistorySchema);
  }

  getPremiumIndex() {
    return this.request('/fapi/v1/premiumIndex', { symbol: config.MARKET_SYMBOL }, premiumIndexSchema);
  }

  getDepth(levels = config.ORDERBOOK_DEPTH_LEVELS) {
    const supportedLimit = levels <= 5 ? 5 : levels <= 10 ? 10 : levels <= 20 ? 20 : levels <= 50 ? 50 : 100;
    return this.request('/fapi/v1/depth', { symbol: config.MARKET_SYMBOL, limit: supportedLimit }, depthSchema);
  }

  getTopTraderPositionRatio(startTime: number, endTime: number, limit = 500) {
    return this.request('/futures/data/topLongShortPositionRatio', { symbol: config.MARKET_SYMBOL, period: '5m', startTime, endTime, limit }, topTraderRatioSchema);
  }

  getGlobalAccountRatio(startTime: number, endTime: number, limit = 500) {
    return this.request('/futures/data/globalLongShortAccountRatio', { symbol: config.MARKET_SYMBOL, period: '5m', startTime, endTime, limit }, topTraderRatioSchema);
  }
}

export const binance = new BinanceClient();
