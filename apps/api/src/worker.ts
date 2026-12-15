import { Worker } from 'bullmq';
import { latestCompletedSessionWindows } from '@esi/shared';
import { config } from './config.js';
import { prisma } from './database/prisma.js';
import { intelligenceQueue, JOBS, redis, registerSchedulers } from './scheduler/queue.js';
import { processJob } from './workers/processor.js';
import { startLiquidationListener, stopLiquidationListener } from './services/binance/liquidations-listener.js';

await registerSchedulers();
startLiquidationListener();
await intelligenceQueue.add(JOBS.NEWS, {}, {
  jobId: `startup-news-${Math.floor(Date.now() / (config.NEWS_POLL_MINUTES * 60_000))}`,
  attempts: 3,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: true,
});

const priorBackfill = await prisma.backfillRun.findFirst({ orderBy: { startedAt: 'desc' } });
if (!priorBackfill || priorBackfill.status !== 'COMPLETE' || priorBackfill.completedDays < config.HISTORICAL_DAYS) {
  const latestDate = latestCompletedSessionWindows(1)[0]!.sessionDate;
  await intelligenceQueue.add(JOBS.BACKFILL, {}, { jobId: `automatic-backfill-${latestDate}-${priorBackfill?.completedDays ?? 0}`, attempts: 4, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: true });
}

const latest = latestCompletedSessionWindows(1)[0]!;
const existing = await prisma.dailySessionSummary.findFirst({ where: { sessionDate: latest.start } });
if (!existing?.finalizedAt) {
  await intelligenceQueue.add(JOBS.FINALIZE, { sessionDate: latest.sessionDate }, { jobId: `startup-reconcile-${latest.sessionDate}`, attempts: 4 });
} else {
  const existingReport = await prisma.dailyAiReport.findUnique({ where: { sessionId: existing.id } });
  const reportDueAt = new Date(latest.end.getTime() + 5 * 60_000);
  if (!existingReport?.publishedAt && new Date() >= reportDueAt) {
    await intelligenceQueue.add(JOBS.REPORT, { sessionDate: latest.sessionDate }, {
      jobId: `catchup-report-${latest.sessionDate}`,
      attempts: 4,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}

function istClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${value('year')}-${value('month')}-${value('day')}`, minutes: Number(value('hour')) * 60 + Number(value('minute')) };
}

const local = istClock();
const [telegramHour, telegramMinute] = config.TELEGRAM_REPORT_TIME.split(':').map(Number);
const telegramDueMinutes = telegramHour! * 60 + telegramMinute!;
if (config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID && local.minutes >= telegramDueMinutes && local.minutes < 18 * 60) {
  await intelligenceQueue.add(JOBS.TELEGRAM, { sessionDate: local.date, scheduledFor: `${local.date}T${config.TELEGRAM_REPORT_TIME}:00+05:30` }, {
    jobId: `startup-telegram-${local.date}`,
    attempts: 4,
    backoff: { type: 'exponential', delay: 20_000 },
    removeOnComplete: true,
    removeOnFail: true,
  });
}

const worker = new Worker('eth-session-intelligence', processJob, { connection: redis, concurrency: 3, lockDuration: 120_000 });
worker.on('completed', (job) => console.info({ jobId: job.id, name: job.name }, 'background job completed'));
worker.on('failed', (job, error) => console.error({ jobId: job?.id, name: job?.name, error: error.message }, 'background job failed'));

async function shutdown(signal: string) {
  console.info({ signal }, 'shutting down worker');
  stopLiquidationListener();
  await worker.close();
  await intelligenceQueue.close();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

console.info({ timezone: config.TIMEZONE }, 'ETH Session Intelligence worker started');
