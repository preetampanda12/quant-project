import { config } from './config.js';
import { prisma } from './database/prisma.js';
import { intelligenceQueue, JOBS, redis } from './scheduler/queue.js';
import { withTelegramLock } from './services/telegram/lock.js';
import { recoverTelegramDelivery } from './services/telegram/recovery.js';
import { assertTelegramDeadline, telegramDeadline } from './services/telegram/policy.js';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const value = (flag: string) => args[args.indexOf(flag) + 1];

try {
  if (!args.length || args.includes('--list')) {
    console.info(JSON.stringify(await prisma.telegramDelivery.findMany({
      orderBy: { createdAt: 'desc' }, take: 20,
      select: { id: true, sessionDate: true, status: true, messageIds: true, failureReason: true, sentAt: true },
    }), null, 2));
  } else {
    const id = args.includes('--id') ? value('--id') : undefined;
    if (!id) throw new Error('Usage: --list OR --id ID (--ack-message-id NUMBER | --confirm-not-received | --resume)');
    const modes = ['--ack-message-id', '--confirm-not-received', '--resume'].filter((flag) => args.includes(flag));
    if (modes.length !== 1) throw new Error('Choose exactly one recovery action after verifying the Telegram chat');
    if (!config.TELEGRAM_BOT_TOKEN || !config.TELEGRAM_CHAT_ID) throw new Error('Telegram credentials are not configured');
    const current = await prisma.telegramDelivery.findUnique({ where: { id } });
    if (!current) throw new Error('Delivery not found');
    if (current.chatIdHash !== createHash('sha256').update(config.TELEGRAM_CHAT_ID).digest('hex')) throw new Error('Configured chat differs from the saved delivery');
    const date = current.sessionDate.toISOString().slice(0, 10);
    await withTelegramLock(date, async () => {
      const delivery = args.includes('--resume') ? await prisma.telegramDelivery.findUniqueOrThrow({ where: { id } })
        : await recoverTelegramDelivery(id, args.includes('--ack-message-id') ? { messageId: Number(value('--ack-message-id')) } : { confirmedNotReceived: true });
      if (['READY', 'FAILED'].includes(delivery.status)) {
        assertTelegramDeadline(telegramDeadline(date));
        await intelligenceQueue.add(JOBS.TELEGRAM, { sessionDate: date, scheduledFor: new Date().toISOString() }, {
          jobId: `telegram-recovery-${id}-${Date.now()}`, attempts: 4,
          backoff: { type: 'exponential', delay: 20_000 }, removeOnComplete: 100, removeOnFail: 100,
        });
        console.info('Verified delivery queued; worker will resume unsent parts before the 18:00 IST deadline.');
      } else console.info(`Delivery status: ${delivery.status}. No message queued.`);
    });
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Telegram recovery failed');
  process.exitCode = 1;
} finally {
  await intelligenceQueue.close();
  await redis.quit();
  await prisma.$disconnect();
}
