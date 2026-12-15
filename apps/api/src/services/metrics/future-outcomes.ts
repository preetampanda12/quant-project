import { Prisma } from '../../generated/prisma/client.js';
import { priceMetrics } from '@esi/shared';
import { prisma } from '../../database/prisma.js';

/**
 * Research-only outcome capture. It refuses to write until the entire outcome
 * window is historical, preserving the report-time/future-data boundary.
 */
export async function recordCompletedFutureOutcome(sessionId: string, outcomeStart: Date, outcomeEnd: Date, now = new Date()) {
  const session = await prisma.dailySessionSummary.findUnique({ where: { id: sessionId } });
  if (!session) throw new Error('Session not found');
  if (outcomeStart < session.windowEnd) throw new Error('Outcome window must start after the observation window closes');
  if (outcomeEnd <= outcomeStart) throw new Error('Outcome window end must be after its start');
  if (outcomeEnd > now) throw new Error('Future outcome cannot be stored before it has occurred');
  const candles = await prisma.marketCandle5m.findMany({
    where: { symbol: session.symbol, openTime: { gte: outcomeStart, lt: outcomeEnd } }, orderBy: { openTime: 'asc' },
  });
  const metrics = priceMetrics(candles.map((candle) => ({
    timestamp: candle.openTime,
    open: candle.open.toNumber(), high: candle.high.toNumber(), low: candle.low.toNumber(), close: candle.close.toNumber(),
  })));
  return prisma.futureOutcome.upsert({
    where: { sessionId },
    create: {
      sessionId, outcomeWindowStart: outcomeStart, outcomeWindowEnd: outcomeEnd,
      priceChangePercent: metrics?.changePercent == null ? null : new Prisma.Decimal(metrics.changePercent),
      metadata: { candleCount: candles.length, calculatedAfterWindow: true },
    },
    update: {
      outcomeWindowStart: outcomeStart, outcomeWindowEnd: outcomeEnd,
      priceChangePercent: metrics?.changePercent == null ? null : new Prisma.Decimal(metrics.changePercent),
      metadata: { candleCount: candles.length, calculatedAfterWindow: true }, calculatedAt: now,
    },
  });
}
