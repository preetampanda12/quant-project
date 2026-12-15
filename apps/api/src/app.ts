import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import { ZodError } from 'zod';
import { config } from './config.js';
import { healthRoutes } from './routes/health.js';
import { marketRoutes } from './routes/market.js';
import { sessionRoutes } from './routes/sessions.js';
import { analyticsRoutes } from './routes/analytics.js';
import { reportRoutes } from './routes/reports.js';
import { aiRoutes } from './routes/ai.js';
import { dataRoutes } from './routes/data.js';
import { streamRoutes } from './routes/stream.js';
import { newsRoutes } from './routes/news.js';

export async function buildApp() {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL, transport: config.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined },
    trustProxy: true,
    bodyLimit: 64 * 1024,
  });
  await app.register(cors, { origin: config.CORS_ORIGIN.split(',').map((origin) => origin.trim()), credentials: true });
  await app.register(rateLimit, { max: 180, timeWindow: '1 minute' });
  await app.register(sensible);

  await app.register(async (api) => {
    await api.register(healthRoutes);
    await api.register(marketRoutes);
    await api.register(sessionRoutes);
    await api.register(analyticsRoutes);
    await api.register(reportRoutes);
    await api.register(aiRoutes);
    await api.register(dataRoutes);
    await api.register(streamRoutes);
    await api.register(newsRoutes);
  }, { prefix: '/api' });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) return reply.code(400).send({ error: 'Invalid request', issues: error.issues });
    const normalized = error instanceof Error ? error : new Error(String(error));
    const statusCode = Number((error as { statusCode?: number }).statusCode) || 500;
    if (statusCode >= 500) app.log.error({ error }, 'request failed');
    return reply.code(statusCode).send({ error: statusCode >= 500 ? 'Request could not be completed' : normalized.message, details: config.NODE_ENV === 'development' ? normalized.message : undefined });
  });
  return app;
}
