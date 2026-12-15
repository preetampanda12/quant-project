import { currentSessionWindow, isObservationWindowActive, orderBookImbalance } from '@esi/shared';
import { Prisma } from '../generated/prisma/client.js';
import { config } from '../config.js';
import { prisma } from '../database/prisma.js';
import { binance } from './binance/client.js';
import { ingestHistoricalWindow } from './backfill/ingest-window.js';
import { publishEvent } from './events.js';
import { summarizeSession } from './metrics/summarize.js';

async function checkpoint(dataset: string, success: boolean, exchangeTime?: Date, error?: string) {
  await prisma.ingestionCheckpoint.upsert({
    where: { symbol_dataset: { symbol: config.MARKET_SYMBOL, dataset } },
    create: { symbol: config.MARKET_SYMBOL, dataset, lastExchangeTime: exchangeTime, lastSuccessAt: success ? new Date() : null, lastErrorAt: success ? null : new Date(), lastError: error },
    update: success
      ? { lastExchangeTime: exchangeTime, lastSuccessAt: new Date(), lastError: null }
      : { lastErrorAt: new Date(), lastError: error },
  });
}

export async function collectLiveObservation(now = new Date()) {
  if (!isObservationWindowActive(now)) return { active: false, reason: 'Outside Asia Session Analysis Window' };
  const window = currentSessionWindow(now);
  const errors: string[] = [];

  const priorMarketCheckpoint = await prisma.ingestionCheckpoint.findUnique({
    where: { symbol_dataset: { symbol: config.MARKET_SYMBOL, dataset: 'five_minute_market_data' } },
  });
  const marketIntervalsDue = !priorMarketCheckpoint?.lastSuccessAt || now.getTime() - priorMarketCheckpoint.lastSuccessAt.getTime() >= 4 * 60_000;
  if (marketIntervalsDue) {
    try {
      const activeEnd = Math.min(now.getTime(), window.end.getTime());
      const expectedCompletedCandles = Math.max(0, Math.floor((activeEnd - window.start.getTime()) / 300_000));
      const storedCandleCount = await prisma.marketCandle5m.count({
        where: { symbol: config.MARKET_SYMBOL, openTime: { gte: window.start, lt: new Date(activeEnd) } },
      });
      const needsSessionCatchup = storedCandleCount < expectedCompletedCandles;
      const recentStart = needsSessionCatchup
        ? window.start.getTime()
        : Math.max(window.start.getTime(), Math.floor((now.getTime() - 20 * 60_000) / 300_000) * 300_000);
      const recentWindow = { ...window, start: new Date(recentStart), end: new Date(Math.min(now.getTime(), window.end.getTime())) };
      const result = await ingestHistoricalWindow(recentWindow);
      errors.push(...result.errors);
      await checkpoint('five_minute_market_data', true, recentWindow.end);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(message);
      await checkpoint('five_minute_market_data', false, undefined, message);
    }
  }

  try {
    const depth = await binance.getDepth();
    const bids = depth.bids.slice(0, config.ORDERBOOK_DEPTH_LEVELS).map(([price, quantity]) => [Number(price), Number(quantity)] as [number, number]);
    const asks = depth.asks.slice(0, config.ORDERBOOK_DEPTH_LEVELS).map(([price, quantity]) => [Number(price), Number(quantity)] as [number, number]);
    const calculated = orderBookImbalance(bids, asks);
    const timestamp = new Date(depth.T ?? depth.E ?? now.getTime());
    if (timestamp < window.start || timestamp >= window.end) throw new Error('Order-book snapshot timestamp is outside the active window');
    await prisma.orderBookSnapshot.upsert({
      where: { symbol_timestamp: { symbol: config.MARKET_SYMBOL, timestamp } },
      create: {
        symbol: config.MARKET_SYMBOL, timestamp, lastUpdateId: BigInt(depth.lastUpdateId),
        bidNotional: new Prisma.Decimal(calculated.bidNotional), askNotional: new Prisma.Decimal(calculated.askNotional),
        imbalance: calculated.imbalance === null ? null : new Prisma.Decimal(calculated.imbalance), depthLevels: config.ORDERBOOK_DEPTH_LEVELS,
        bestBid: bids[0] ? new Prisma.Decimal(bids[0][0]) : null, bestAsk: asks[0] ? new Prisma.Decimal(asks[0][0]) : null,
        sourceEndpoint: '/fapi/v1/depth',
      },
      update: {},
    });
    await checkpoint('order_book', true, timestamp);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`order book: ${message}`);
    await checkpoint('order_book', false, undefined, message);
  }

  const summary = await summarizeSession(window, 'LIVE');
  publishEvent({ type: 'market-update', data: { sessionId: summary.id, errors } });
  return { active: true, sessionId: summary.id, errors };
}
