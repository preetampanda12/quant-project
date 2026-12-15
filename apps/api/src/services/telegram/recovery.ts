import { prisma } from '../../database/prisma.js';
import { splitTelegramText } from './client.js';
import { telegramDeadline } from './policy.js';

export type TelegramRecovery = { messageId: number } | { confirmedNotReceived: true };

// Caller holds the same renewable per-session lock as the sending worker.
export async function recoverTelegramDelivery(id: string, resolution: TelegramRecovery, now = new Date()) {
  const delivery = await prisma.telegramDelivery.findUnique({ where: { id } });
  if (!delivery) throw new Error('Telegram delivery not found');
  if (!['REVIEW_REQUIRED', 'SENDING'].includes(delivery.status)) throw new Error('Only uncertain deliveries can be reconciled');
  if (!delivery.reportText) throw new Error('Delivery has no saved report');
  const totalParts = splitTelegramText(delivery.reportText).length;
  const ids = Array.isArray(delivery.messageIds) ? delivery.messageIds.filter((value): value is number => typeof value === 'number') : [];
  if ('messageId' in resolution) {
    if (!Number.isSafeInteger(resolution.messageId) || resolution.messageId <= 0) throw new Error('A valid Telegram message ID is required');
    if (!ids.includes(resolution.messageId)) ids.push(resolution.messageId);
  } else if (resolution.confirmedNotReceived !== true) throw new Error('Explicit chat verification is required');
  if (ids.length > totalParts || !totalParts) throw new Error('Acknowledgements do not match saved report parts');
  const allReceived = ids.length === totalParts;
  const expired = now.getTime() + 16_000 >= telegramDeadline(delivery.sessionDate.toISOString().slice(0, 10)).getTime();
  return prisma.telegramDelivery.update({
    where: { id },
    data: {
      messageIds: ids,
      status: allReceived ? 'SENT' : expired ? 'EXPIRED' : 'READY',
      sentAt: allReceived ? now : null,
      failureReason: `Manually reconciled ${now.toISOString()}: ${'messageId' in resolution ? `acknowledged message ${resolution.messageId}` : 'confirmed missing part'}. Previous: ${delivery.failureReason ?? delivery.status}`,
    },
  });
}
