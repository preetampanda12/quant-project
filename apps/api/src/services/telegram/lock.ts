import { randomUUID } from 'node:crypto';
import { redis } from '../../scheduler/queue.js';

export async function withTelegramLock<T>(sessionDate: string, work: (assertLease: () => void) => Promise<T>): Promise<T> {
  const key = `telegram-report-lock-${sessionDate}`;
  const owner = randomUUID();
  if (!await redis.set(key, owner, 'EX', 120, 'NX')) throw new Error('Telegram report for this date is already in progress');
  let valid = true;
  let renewedAt = Date.now();
  const timer = setInterval(() => {
    void redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], 120) else return 0 end", 1, key, owner)
      .then((result) => { if (result !== 1) valid = false; else renewedAt = Date.now(); }).catch(() => { valid = false; });
  }, 30_000);
  timer.unref();
  try {
    return await work(() => { if (!valid || Date.now() - renewedAt > 100_000) throw new Error('Telegram delivery lock lost; retry after the active worker stops'); });
  } finally {
    clearInterval(timer);
    await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", 1, key, owner);
  }
}
