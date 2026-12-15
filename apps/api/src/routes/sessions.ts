import type { FastifyPluginAsync } from 'fastify';
import { currentSessionWindow } from '@esi/shared';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../database/prisma.js';
import { jsonSafe } from '../utils/json.js';

const dateParams = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const recentQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), search: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), status: z.enum(['COMPLETE', 'PARTIAL', 'UNAVAILABLE', 'PROCESSING', 'FAILED']).optional() });

function range(date: string) {
  const start = new Date(`${date}T00:00:00.000Z`);
  return { gte: start, lt: new Date(start.getTime() + 86_400_000) };
}

export const sessionRoutes: FastifyPluginAsync = async (app) => {
  app.get('/session/current', async () => {
    const window = currentSessionWindow();
    const summary = await prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: window.start }, include: { aiReports: true } });
    return jsonSafe({ window, summary });
  });

  app.get('/session/:date', async (request, reply) => {
    const { date } = dateParams.parse(request.params);
    const summary = await prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: range(date) }, include: { aiReports: true } });
    if (!summary) return reply.code(404).send({ error: `No session found for ${date}` });
    return jsonSafe(summary);
  });

  app.get('/sessions/recent', async (request) => {
    const query = recentQuery.parse(request.query);
    const rows = await prisma.dailySessionSummary.findMany({
      where: { symbol: config.MARKET_SYMBOL, status: query.status, ...(query.search ? { sessionDate: range(query.search) } : {}) },
      orderBy: { sessionDate: 'desc' }, take: query.limit, include: { aiReports: { select: { status: true, publishedAt: true } } },
    });
    return jsonSafe(rows);
  });
};
