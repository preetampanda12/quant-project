import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { config } from '../config.js';

export const redis = new IORedis(config.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
export const intelligenceQueue = new Queue('eth-session-intelligence', { connection: redis });

export const JOBS = {
  BACKFILL: 'initial-backfill',
  COLLECT: 'collect-live-observation',
  FINALIZE: 'finalize-session',
  REPORT: 'generate-daily-report',
  NEWS: 'ingest-news-intelligence',
  TELEGRAM: 'send-daily-telegram-intelligence',
} as const;

export async function registerSchedulers() {
  const [telegramHour, telegramMinute] = config.TELEGRAM_REPORT_TIME.split(':').map(Number);
  await Promise.all([
    intelligenceQueue.upsertJobScheduler('live-collector-60s', { every: config.ORDERBOOK_POLL_SECONDS * 1000 }, {
      name: JOBS.COLLECT, data: {}, opts: { attempts: 4, backoff: { type: 'exponential', delay: 2_000 }, removeOnComplete: 500, removeOnFail: 1_000 },
    }),
    intelligenceQueue.upsertJobScheduler('daily-finalize-utc', { pattern: '0 1 12 * * *', tz: 'UTC' }, {
      name: JOBS.FINALIZE, data: {}, opts: { attempts: 5, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: 100, removeOnFail: 500 },
    }),
    intelligenceQueue.upsertJobScheduler('daily-report-utc', { pattern: '0 5 12 * * *', tz: 'UTC' }, {
      name: JOBS.REPORT, data: {}, opts: { attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: 100, removeOnFail: 500 },
    }),
    intelligenceQueue.upsertJobScheduler('news-intelligence-poll', { every: config.NEWS_POLL_MINUTES * 60_000 }, {
      name: JOBS.NEWS, data: {}, opts: { attempts: 3, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: 200, removeOnFail: 500 },
    }),
    intelligenceQueue.upsertJobScheduler('daily-telegram-report-ist', { pattern: `0 ${telegramMinute} ${telegramHour} * * *`, tz: config.TIMEZONE }, {
      name: JOBS.TELEGRAM, data: {}, opts: { attempts: 4, backoff: { type: 'exponential', delay: 20_000 }, removeOnComplete: 100, removeOnFail: 500 },
    }),
  ]);
}
