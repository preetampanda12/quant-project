import { Prisma, SessionStatus } from '../../generated/prisma/client.js';
import { latestCompletedSessionWindows } from '@esi/shared';
import { config } from '../../config.js';
import { prisma } from '../../database/prisma.js';
import { summarizeSession } from '../metrics/summarize.js';
import { ingestHistoricalWindow } from './ingest-window.js';

export async function runInitialBackfill(now = new Date()) {
  const run = await prisma.backfillRun.create({ data: { requestedDays: config.HISTORICAL_DAYS } });
  const errors: Array<{ sessionDate: string; error: string }> = [];
  const coverage: Record<string, Prisma.InputJsonValue> = {};
  let completedDays = 0;

  for (const window of latestCompletedSessionWindows(config.HISTORICAL_DAYS, now)) {
    try {
      const result = await ingestHistoricalWindow(window);
      await summarizeSession(window, 'BACKFILLED');
      coverage[window.sessionDate] = result as unknown as Prisma.InputJsonValue;
      if (result.errors.length) errors.push({ sessionDate: window.sessionDate, error: result.errors.join('; ') });
      completedDays += 1;
      await prisma.backfillRun.update({ where: { id: run.id }, data: { completedDays, coverage, errors } });
    } catch (error) {
      errors.push({ sessionDate: window.sessionDate, error: error instanceof Error ? error.message : String(error) });
      await prisma.backfillRun.update({ where: { id: run.id }, data: { completedDays, coverage, errors } });
    }
  }

  const status = completedDays === 0 ? SessionStatus.FAILED : errors.length ? SessionStatus.PARTIAL : SessionStatus.COMPLETE;
  return prisma.backfillRun.update({ where: { id: run.id }, data: { status, completedDays, completedAt: new Date(), errors, coverage } });
}
