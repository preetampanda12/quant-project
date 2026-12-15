import { sessionWindowForDate } from '@esi/shared';

export class TelegramDeadlineError extends Error {}

export function istDate(now: Date) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function telegramDeadline(sessionDate: string) {
  const window = sessionWindowForDate(sessionDate);
  if (window.start.toISOString().slice(0, 10) !== sessionDate) throw new Error('Invalid session date');
  return new Date(`${sessionDate}T12:30:00.000Z`); // 18:00 IST
}

export function assertTelegramDeadline(deadline: Date, now = Date.now(), reserveMs = 16_000) {
  if (now + reserveMs >= deadline.getTime()) throw new TelegramDeadlineError('18:00 IST delivery deadline reached; no further messages will be sent');
}

export function resolveTelegramJobDate(job: {
  data: { sessionDate?: unknown; scheduledFor?: unknown };
  timestamp: number;
  opts: { prevMillis?: number; delay?: number };
}) {
  const scheduledAt = typeof job.data.scheduledFor === 'string'
    ? new Date(job.data.scheduledFor)
    : new Date(job.opts.prevMillis ?? job.timestamp + (job.opts.delay ?? 0));
  if (!Number.isFinite(scheduledAt.getTime())) throw new Error('Telegram job has invalid scheduled time');
  const sessionDate = typeof job.data.sessionDate === 'string' ? job.data.sessionDate : istDate(scheduledAt);
  telegramDeadline(sessionDate);
  return { sessionDate, scheduledFor: scheduledAt.toISOString() };
}
