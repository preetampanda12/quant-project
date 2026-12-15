import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../database/prisma.js';
import { binance } from '../services/binance/client.js';
import { jsonSafe } from '../utils/json.js';

const candlesQuery = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(1500).default(300),
});

export const marketRoutes: FastifyPluginAsync = async (app) => {
  app.get('/market/current', async (_request, reply) => {
    const [premium, oi, orderBook] = await Promise.allSettled([
      binance.getPremiumIndex(), binance.getCurrentOpenInterest(),
      prisma.orderBookSnapshot.findFirst({ where: { symbol: config.MARKET_SYMBOL }, orderBy: { timestamp: 'desc' } }),
    ]);
    if (premium.status === 'rejected' && oi.status === 'rejected') {
      return reply.code(503).send({ error: 'Live Binance market data is unavailable', details: [String(premium.reason), String(oi.reason)] });
    }
    return jsonSafe({
      symbol: config.MARKET_SYMBOL,
      price: premium.status === 'fulfilled' ? Number(premium.value.markPrice) : null,
      indexPrice: premium.status === 'fulfilled' ? Number(premium.value.indexPrice) : null,
      indicativeFundingRate: premium.status === 'fulfilled' ? Number(premium.value.lastFundingRate) : null,
      nextFundingTime: premium.status === 'fulfilled' ? new Date(premium.value.nextFundingTime) : null,
      currentOpenInterest: oi.status === 'fulfilled' ? Number(oi.value.openInterest) : null,
      exchangeTime: premium.status === 'fulfilled' ? new Date(premium.value.time) : oi.status === 'fulfilled' ? new Date(oi.value.time) : null,
      orderBook: orderBook.status === 'fulfilled' ? orderBook.value : null,
      warnings: [premium, oi].filter((result) => result.status === 'rejected').map((result) => String((result as PromiseRejectedResult).reason)),
    });
  });

  app.get('/market/candles', async (request) => {
    const query = candlesQuery.parse(request.query);
    const rows = await prisma.marketCandle5m.findMany({
      where: { symbol: config.MARKET_SYMBOL, openTime: { gte: query.from, lte: query.to } }, orderBy: { openTime: 'asc' }, take: query.limit,
    });
    return jsonSafe(rows);
  });
};
