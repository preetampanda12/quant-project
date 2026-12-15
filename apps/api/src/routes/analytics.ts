import type { FastifyPluginAsync } from 'fastify';
import { cumulativeVolumeDelta, fundingMetrics, liquidationMetrics, positioningMetrics, sessionWindowForDate } from '@esi/shared';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../database/prisma.js';
import { binance } from '../services/binance/client.js';
import { jsonSafe } from '../utils/json.js';

const dateQuery = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const compareQuery = z.object({ dates: z.string().transform((value) => value.split(',').filter(Boolean)).pipe(z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(2).max(10)) });

function dateRange(date: string) {
  const start = new Date(`${date}T00:00:00.000Z`);
  return { gte: start, lt: new Date(start.getTime() + 86_400_000) };
}

async function resolveDate(input?: string) {
  if (input) return input;
  const latest = await prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL }, orderBy: { sessionDate: 'desc' } });
  if (!latest) throw Object.assign(new Error('No session data is available yet'), { statusCode: 404 });
  return latest.sessionDate.toISOString().slice(0, 10);
}

export const analyticsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/analytics/oi', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const [summary, points, prices] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.openInterest5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      prisma.marketCandle5m.findMany({ where: { symbol: config.MARKET_SYMBOL, openTime: dateRange(date) }, orderBy: { openTime: 'asc' }, select: { openTime: true, close: true } }),
    ]);
    return jsonSafe({ date, summary, points, prices });
  });

  app.get('/analytics/cvd', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const [summary, rows, prices] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.takerVolume5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      prisma.marketCandle5m.findMany({ where: { symbol: config.MARKET_SYMBOL, openTime: dateRange(date) }, orderBy: { openTime: 'asc' }, select: { openTime: true, close: true } }),
    ]);
    const metrics = cumulativeVolumeDelta(rows.map((row) => ({ timestamp: row.timestamp, buyVolume: row.buyVolume.toNumber(), sellVolume: row.sellVolume.toNumber() })));
    return jsonSafe({ date, label: 'Aggregated Taker CVD', summary, metrics, prices });
  });

  app.get('/analytics/funding', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const [summary, events, current, historical] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.fundingEvent.findMany({ where: { symbol: config.MARKET_SYMBOL, fundingTime: dateRange(date) }, orderBy: { fundingTime: 'asc' } }),
      binance.getPremiumIndex().catch(() => null),
      prisma.dailySessionSummary.findMany({ where: { symbol: config.MARKET_SYMBOL, sessionDate: { lt: new Date(`${date}T00:00:00.000Z`) }, latestFundingRate: { not: null } }, orderBy: { sessionDate: 'desc' }, take: 20, select: { sessionDate: true, latestFundingRate: true, averageFundingRate: true, fundingEventCount: true } }),
    ]);
    const metrics = fundingMetrics(events.map((event) => ({ timestamp: event.fundingTime, rate: event.fundingRate.toNumber() })));
    return jsonSafe({ date, summary, confirmedEvents: events, metrics, historical, indicativeCurrent: current ? { rate: Number(current.lastFundingRate), nextFundingTime: new Date(current.nextFundingTime), observedAt: new Date(current.time) } : null });
  });

  app.get('/analytics/orderbook', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const [summary, snapshots] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.orderBookSnapshot.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
    ]);
    return jsonSafe({ date, summary, snapshots, unavailableReason: snapshots.length ? null : 'Historical order book data unavailable — live collection begins after system activation.' });
  });

  app.get('/analytics/positioning', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const [summary, rows, prices] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.topTraderRatio5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      prisma.marketCandle5m.findMany({ where: { symbol: config.MARKET_SYMBOL, openTime: dateRange(date) }, orderBy: { openTime: 'asc' }, select: { openTime: true, close: true } }),
    ]);
    const metrics = positioningMetrics(rows.map((row) => ({
      timestamp: row.timestamp,
      topLongRatio: row.topLongRatio.toNumber(),
      topShortRatio: row.topShortRatio.toNumber(),
      topLongShortRatio: row.topLongShortRatio.toNumber(),
      globalLongRatio: row.globalLongRatio?.toNumber() ?? null,
      globalShortRatio: row.globalShortRatio?.toNumber() ?? null,
      globalLongShortRatio: row.globalLongShortRatio?.toNumber() ?? null,
    })));
    return jsonSafe({ date, summary, metrics, rows, prices });
  });

  app.get('/analytics/liquidations', async (request) => {
    const date = await resolveDate(dateQuery.parse(request.query).date);
    const window = sessionWindowForDate(date);
    const [summary, events, streamCheckpoint] = await Promise.all([
      prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) } }),
      prisma.forcedLiquidation.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: { gte: window.start, lt: window.end } }, orderBy: { timestamp: 'asc' } }),
      prisma.ingestionCheckpoint.findUnique({ where: { symbol_dataset: { symbol: config.MARKET_SYMBOL, dataset: 'liquidation_stream' } } }),
    ]);
    const metrics = liquidationMetrics(events.map((event) => ({
      timestamp: event.timestamp,
      side: event.side as 'BUY' | 'SELL',
      liquidatedSide: event.liquidatedSide as 'LONG' | 'SHORT',
      price: event.price.toNumber(),
      quantity: event.quantity.toNumber(),
      notionalUsd: event.notionalUsd.toNumber(),
    })));
    const heartbeatFresh = streamCheckpoint?.lastSuccessAt
      ? Date.now() - streamCheckpoint.lastSuccessAt.getTime() < 90_000
      : false;
    const connected = Boolean(heartbeatFresh && (!streamCheckpoint?.lastErrorAt || streamCheckpoint.lastSuccessAt! > streamCheckpoint.lastErrorAt));
    return jsonSafe({
      date,
      summary,
      metrics,
      events,
      streamStatus: {
        connected,
        lastHeartbeatAt: streamCheckpoint?.lastSuccessAt ?? null,
        lastExchangeMessageAt: streamCheckpoint?.lastExchangeTime ?? null,
        lastError: streamCheckpoint?.lastError ?? null,
        metadata: streamCheckpoint?.metadata ?? null,
      },
    });
  });

  app.get('/analytics/compare', async (request) => {
    const { dates } = compareQuery.parse(request.query);
    const sessions = await prisma.dailySessionSummary.findMany({ where: { symbol: config.MARKET_SYMBOL, sessionDate: { in: dates.map((date) => new Date(`${date}T00:00:00.000Z`)) } }, orderBy: { sessionDate: 'asc' } });
    return jsonSafe({ requested: dates, sessions });
  });
};
