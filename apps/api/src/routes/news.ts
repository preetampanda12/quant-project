import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma.js';
import { intelligenceQueue, JOBS } from '../scheduler/queue.js';
import { jsonSafe } from '../utils/json.js';
import { config } from '../config.js';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sourceType: z.enum(['ALL', 'OFFICIAL', 'MEDIA']).default('ALL'),
  sentiment: z.enum(['ALL', 'BULLISH', 'BEARISH', 'NEUTRAL', 'UNCERTAIN', 'PENDING']).default('ALL'),
  minImpact: z.coerce.number().int().min(0).max(100).default(0),
});

export const newsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/news', async (request) => {
    const query = querySchema.parse(request.query);
    const where = {
      relevanceScore: { gte: 0.3 },
      ...(query.sourceType === 'ALL' ? {} : { sourceType: query.sourceType }),
      ...(query.sentiment === 'ALL' ? {} : query.sentiment === 'PENDING' ? { sentiment: null } : { sentiment: query.sentiment }),
      ...(query.minImpact > 0 ? { impactScore: { gte: query.minImpact } } : {}),
    };
    const [articles, total, highImpact, official, checkpoints] = await Promise.all([
      prisma.newsArticle.findMany({
        where,
        orderBy: [{ impactScore: { sort: 'desc', nulls: 'last' } }, { publishedAt: 'desc' }],
        take: query.limit,
        select: {
          id: true, canonicalUrl: true, sourceName: true, sourceType: true, title: true, description: true,
          publishedAt: true, fetchedAt: true, relevanceScore: true, credibilityScore: true, eventType: true,
          sentiment: true, impactHorizon: true, impactScore: true, confidence: true, aiSummary: true,
          aiRationale: true, aiAnalyzedAt: true, analysisVersion: true, marketConfirmation: true,
          contentFetchedAt: true,
        },
      }),
      prisma.newsArticle.count({ where }),
      prisma.newsArticle.count({ where: { ...where, impactScore: { gte: Math.max(70, query.minImpact) } } }),
      prisma.newsArticle.count({ where: { ...where, sourceType: 'OFFICIAL' } }),
      prisma.ingestionCheckpoint.findMany({ where: { symbol: 'NEWS' }, orderBy: { dataset: 'asc' } }),
    ]);
    const times = articles.map((article) => article.publishedAt.getTime());
    const candles = times.length ? await prisma.marketCandle5m.findMany({
      where: {
        symbol: config.MARKET_SYMBOL,
        closeTime: {
          gte: new Date(Math.min(...times) - 15 * 60_000),
          lte: new Date(Math.max(...times) + 40 * 60_000),
        },
      },
      orderBy: { closeTime: 'asc' },
      select: { closeTime: true, close: true },
    }) : [];
    const withReaction = articles.map((article) => {
      const published = article.publishedAt.getTime();
      const baseline = [...candles].reverse().find((candle) => candle.closeTime.getTime() <= published && candle.closeTime.getTime() >= published - 15 * 60_000);
      const after = (minutes: number) => candles.find((candle) => {
        const target = published + minutes * 60_000;
        return candle.closeTime.getTime() >= target && candle.closeTime.getTime() <= target + 10 * 60_000;
      });
      const after5 = after(5);
      const after30 = after(30);
      const baselinePrice = baseline ? Number(baseline.close) : null;
      const change = (candle: typeof after5) => baselinePrice && candle ? ((Number(candle.close) - baselinePrice) / baselinePrice) * 100 : null;
      return {
        ...article,
        marketReaction: {
          baselineAt: baseline?.closeTime ?? null,
          baselinePrice,
          after5mPercent: change(after5),
          after30mPercent: change(after30),
          methodology: 'Nearest persisted 5m close before publication; correlation only.',
        },
      };
    });
    const lastSuccessAt = checkpoints.reduce<Date | null>((latest, point) => !point.lastSuccessAt || (latest && latest >= point.lastSuccessAt) ? latest : point.lastSuccessAt, null);
    return jsonSafe({ articles: withReaction, stats: { total, highImpact, official }, lastSuccessAt, checkpoints });
  });

  app.post('/news/refresh', async (_request, reply) => {
    const bucket = Math.floor(Date.now() / 60_000);
    const job = await intelligenceQueue.add(JOBS.NEWS, { manual: true }, {
      jobId: `manual-news-${bucket}`,
      attempts: 3,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
    return reply.code(202).send({ queued: true, jobId: String(job.id) });
  });
};
