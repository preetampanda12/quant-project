import type { FastifyPluginAsync } from 'fastify';
import { config } from '../config.js';
import { prisma } from '../database/prisma.js';
import { jsonSafe } from '../utils/json.js';
import { createHash } from 'node:crypto';

export const dataRoutes: FastifyPluginAsync = async (app) => {
  app.get('/data/coverage', async () => {
    const [sessions, checkpoints, backfill, telegramDelivery] = await Promise.all([
      prisma.dailySessionSummary.findMany({ where: { symbol: config.MARKET_SYMBOL }, orderBy: { sessionDate: 'desc' }, take: 20, select: {
        sessionDate: true, status: true, sourceType: true, candleCoverage: true, oiCoverage: true, takerCoverage: true, obiCoverage: true,
        completeness: true, validity: true, statisticalConfidence: true, missingData: true,
      } }),
      prisma.ingestionCheckpoint.findMany({ orderBy: { dataset: 'asc' } }),
      prisma.backfillRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      prisma.telegramDelivery.findFirst({ where: { symbol: config.MARKET_SYMBOL, chatIdHash: createHash('sha256').update(config.TELEGRAM_CHAT_ID).digest('hex') }, orderBy: { createdAt: 'desc' }, select: { id: true, sessionDate: true, status: true, bias: true, confidence: true, sentAt: true, failureReason: true } }),
    ]);
    return jsonSafe({ sessions, checkpoints, backfill, telegram: {
      configured: Boolean(config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID),
      scheduledTime: config.TELEGRAM_REPORT_TIME,
      timezone: config.TIMEZONE,
      latestDelivery: telegramDelivery,
    }, definitions: {
      completeness: 'The share of expected exchange observations collected.',
      validity: 'Whether collected records pass structural and numeric validation.',
      statisticalConfidence: 'The amount and comparability of evidence supporting a relationship; it is not prediction accuracy.',
    } });
  });
};
