import { describe, expect, it, vi } from 'vitest';
import { BinanceApiError, BinanceClient } from '../src/services/binance/client.js';

describe('Binance API contract adapter', () => {
  it('validates and returns historical open interest', async () => {
    const payload = [{ symbol: 'ETHUSDT', sumOpenInterest: '100.25', sumOpenInterestValue: '250000.50', timestamp: 1_760_832_000_000 }];
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch;
    const client = new BinanceClient('https://fapi.binance.com', fetcher, 0);
    await expect(client.getOpenInterestHistory(1, 2)).resolves.toEqual(payload);
    expect(String(vi.mocked(fetcher).mock.calls[0]?.[0])).toContain('/futures/data/openInterestHist');
  });

  it('rejects malformed numeric records instead of persisting them', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify([{ symbol: 'ETHUSDT', sumOpenInterest: 'not-a-number', sumOpenInterestValue: '2', timestamp: 1 }]), { status: 200 })) as unknown as typeof fetch;
    const client = new BinanceClient('https://fapi.binance.com', fetcher, 0);
    await expect(client.getOpenInterestHistory(1, 2)).rejects.toBeInstanceOf(BinanceApiError);
  });

  it('does not retry or bypass HTTP 418 restrictions', async () => {
    const fetcher = vi.fn(async () => new Response('restricted', { status: 418 })) as unknown as typeof fetch;
    const client = new BinanceClient('https://fapi.binance.com', fetcher, 3);
    await expect(client.getDepth()).rejects.toMatchObject({ status: 418, retryable: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
