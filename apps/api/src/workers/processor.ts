import type { Job } from 'bullmq';
import { latestCompletedSessionWindows, sessionWindowForDate } from '@esi/shared';
import { prisma } from '../database/prisma.js';
import { collectLiveObservation } from '../services/collector.js';
import { publishEvent } from '../services/events.js';
import { runInitialBackfill } from '../services/backfill/run-backfill.js';
import { ingestHistoricalWindow } from '../services/backfill/ingest-window.js';
import { summarizeSession } from '../services/metrics/summarize.js';
import { generateDailyReport } from '../services/reporting/generate-report.js';
import { intelligenceQueue, JOBS } from '../scheduler/queue.js';
import { config } from '../config.js';
import { ingestNews } from '../services/news/ingest.js';
import { deliverDailyTelegramBriefing } from '../services/telegram/daily-briefing.js';
import { withTelegramLock } from '../services/telegram/lock.js';
import { resolveTelegramJobDate, telegramDeadline } from '../services/telegram/policy.js';

export async function processJob(job: Job) {
  const started = Date.now();
  const log = await prisma.backgroundJob.upsert({
    where: { queueJobId: String(job.id) },
    create: { queueJobId: String(job.id), name: job.name, status: 'RUNNING', attempts: job.attemptsMade + 1, startedAt: new Date(), scheduledFor: new Date(job.opts.prevMillis ?? job.timestamp + (job.opts.delay ?? 0)) },
    update: { status: 'RUNNING', attempts: job.attemptsMade + 1, startedAt: new Date(), error: null },
  });
  try {
    let result: unknown;
    if (job.name === JOBS.BACKFILL) result = await runInitialBackfill();
    else if (job.name === JOBS.COLLECT) result = await collectLiveObservation();
    else if (job.name === JOBS.NEWS) result = await ingestNews();
    else if (job.name === JOBS.FINALIZE) {
      const date = typeof job.data?.sessionDate === 'string' ? job.data.sessionDate : latestCompletedSessionWindows(1)[0]!.sessionDate;
      const window = sessionWindowForDate(date);
      const reconciliation = await ingestHistoricalWindow(window);
      const summary = await summarizeSession(window, 'LIVE');
      result = { summary, reconciliation };
      publishEvent({ type: 'session-update', data: { sessionDate: date } });
      const reportDueAt = new Date(window.end.getTime() + 5 * 60_000);
      if (new Date() >= reportDueAt) {
        await intelligenceQueue.add(JOBS.REPORT, { sessionDate: date }, {
          jobId: `catchup-report-${date}`,
          attempts: 4,
          backoff: { type: 'exponential', delay: 10_000 },
          removeOnComplete: true,
          removeOnFail: true,
        });
      }
    } else if (job.name === JOBS.REPORT) {
      const date = typeof job.data?.sessionDate === 'string' ? job.data.sessionDate : latestCompletedSessionWindows(1)[0]!.sessionDate;
      const summary = await prisma.dailySessionSummary.findFirst({ where: { sessionDate: new Date(`${date}T00:00:00.000Z`) } });
      if (!summary) throw new Error(`No finalized summary found for ${date}`);
      result = await generateDailyReport(summary.id);
      publishEvent({ type: 'report-update', data: { sessionDate: date } });
    } else if (job.name === JOBS.TELEGRAM) {
      const bound = resolveTelegramJobDate(job);
      await job.updateData({ ...job.data, ...bound });
      const date = bound.sessionDate;
      if (!config.TELEGRAM_BOT_TOKEN || !config.TELEGRAM_CHAT_ID) {
        result = { status: 'DISABLED', reason: 'Configure Telegram bot token and chat ID' };
      } else {
        result = await withTelegramLock(date, async (assertLease) => {
          if (Date.now() + 16_000 >= telegramDeadline(date).getTime()) {
            return deliverDailyTelegramBriefing(date, undefined, assertLease);
          }
          const summary = await prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: new Date(`${date}T00:00:00.000Z`) } });
          if (!summary?.finalizedAt) {
            const window = sessionWindowForDate(date);
            if (new Date() < window.end) throw new Error('Session has not closed yet');
            await ingestHistoricalWindow(window);
            await summarizeSession(window, 'LIVE');
          }
          let refresh: unknown;
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const budget = Math.min(45_000, Math.max(1, telegramDeadline(date).getTime() - Date.now() - 60_000));
            refresh = await Promise.race([
              ingestNews(),
              new Promise((resolve) => { timer = setTimeout(() => resolve({ warning: 'News refresh exceeded its time budget; using stored news with freshness warnings.' }), budget); }),
            ]);
          } catch {
            refresh = { warning: 'News refresh failed; using stored news with freshness warnings.' };
          } finally {
            if (timer) clearTimeout(timer);
          }
          return deliverDailyTelegramBriefing(date, refresh, assertLease);
        });
      }
    } else throw new Error(`Unknown job: ${job.name}`);

    await prisma.backgroundJob.update({ where: { id: log.id }, data: { status: 'SUCCEEDED', finishedAt: new Date(), durationMs: Date.now() - started, metadata: job.name === JOBS.TELEGRAM ? JSON.parse(JSON.stringify(result)) : undefined } });
    return result;
  } catch (error) {
    await prisma.backgroundJob.update({ where: { id: log.id }, data: { status: 'FAILED', finishedAt: new Date(), durationMs: Date.now() - started, error: error instanceof Error ? error.message : String(error) } });
    throw error;
  }
}
