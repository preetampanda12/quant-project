import type { FastifyPluginAsync } from 'fastify';
import { currentSessionWindow, isObservationWindowActive } from '@esi/shared';
import { databaseHealth, prisma } from '../database/prisma.js';
import { redis } from '../scheduler/queue.js';
import { config } from '../config.js';
import { jsonSafe } from '../utils/json.js';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async (_request, reply) => {
    const checks = await Promise.allSettled([databaseHealth(), redis.ping()]);
    const healthy = checks.every((check) => check.status === 'fulfilled');
    return reply.code(healthy ? 200 : 503).send({
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        postgres: checks[0].status === 'fulfilled' ? checks[0].value : { status: 'error' },
        redis: checks[1].status === 'fulfilled' ? { status: 'ok' } : { status: 'error' },
      },
    });
  });

  app.get('/system/status', async () => {
    const now = new Date();
    const window = currentSessionWindow(now);
    const [checkpoints, lastBackfill, jobs] = await Promise.all([
      prisma.ingestionCheckpoint.findMany({ orderBy: { dataset: 'asc' } }),
      prisma.backfillRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      prisma.backgroundJob.findMany({ orderBy: { createdAt: 'desc' }, take: 15 }),
    ]);
    return jsonSafe({
      now: now.toISOString(), timezone: config.TIMEZONE, market: config.MARKET_SYMBOL,
      observationWindow: { name: 'ASIA_EUROPE_OBSERVATION_WINDOW', label: 'Asia Session Analysis Window', start: window.start, end: window.end, deadline: window.deadline, active: isObservationWindowActive(now) },
      checkpoints, lastBackfill, jobs,
    });
  });
};
