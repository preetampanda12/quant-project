import { z } from 'zod';
import { assertTelegramDeadline, TelegramDeadlineError } from './policy.js';

const telegramResponseSchema = z.object({
  ok: z.boolean(),
  result: z.object({ message_id: z.number().int() }).optional(),
  description: z.string().optional(),
  parameters: z.object({ retry_after: z.number().int().nonnegative().optional() }).optional(),
});

export const TELEGRAM_MESSAGE_LIMIT = 3_900;

export class TelegramDeliveryUncertainError extends Error {}
export class TelegramRejectedError extends Error {
  constructor(public status: number, public retryAfterSeconds?: number) {
    super(`Telegram sendMessage rejected (${status}); ${status === 429 ? 'rate limited' : 'verify bot permissions and chat ID'}`);
  }
}

export const waitForTelegram = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function takeCharacters(value: string, count: number) {
  let end = count;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xD800 && lastCodeUnit <= 0xDBFF) end -= 1;
  return value.slice(0, end);
}

export function splitTelegramText(text: string, limit = TELEGRAM_MESSAGE_LIMIT): string[] {
  if (!Number.isInteger(limit) || limit < 100) throw new Error('Telegram split limit is invalid');
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const chunks: string[] = [];
  let current = '';
  for (const originalLine of normalized.split('\n')) {
    let line = originalLine;
    while (line.length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const part = takeCharacters(line, limit);
      chunks.push(part);
      line = line.slice(part.length);
    }
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > limit) {
      chunks.push(current);
      current = line;
    } else current = candidate;
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function sendTelegramMessage(
  token: string,
  chatId: string,
  text: string,
  fetcher: typeof fetch = fetch,
  deadline?: Date,
): Promise<number> {
  if (!token || !chatId) throw new Error('Telegram delivery is not configured');
  if (deadline) assertTelegramDeadline(deadline);
  if (!text.trim() || text.length > 4096) throw new Error('Telegram message length is invalid');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
      signal: controller.signal,
    });
    const raw = await response.json().catch(() => ({}));
    const parsed = telegramResponseSchema.safeParse(raw);
    if (!response.ok || !parsed.success || !parsed.data.ok || !parsed.data.result) {
      if (response.ok || response.status >= 500) throw new TelegramDeliveryUncertainError('Telegram delivery acknowledgement unavailable; verify chat before retrying');
      throw new TelegramRejectedError(response.status, parsed.success ? parsed.data.parameters?.retry_after : undefined);
    }
    return parsed.data.result.message_id;
  } catch (error) {
    if (error instanceof TelegramDeliveryUncertainError || error instanceof TelegramRejectedError || error instanceof TelegramDeadlineError) throw error;
    throw new TelegramDeliveryUncertainError('Telegram connection interrupted; delivery is uncertain, verify chat before retrying');
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendTelegramWithRetry(token: string, chatId: string, text: string, deadline: Date,
  options: { fetcher?: typeof fetch; wait?: (ms: number) => Promise<void>; assertLease?: () => void } = {}) {
  const wait = options.wait ?? waitForTelegram;
  // Deliberate pacing also applies to the first part after a job retry.
  await wait(1_100);
  for (;;) {
    assertTelegramDeadline(deadline);
    options.assertLease?.();
    try {
      return await sendTelegramMessage(token, chatId, text, options.fetcher, deadline);
    } catch (error) {
      if (!(error instanceof TelegramRejectedError) || error.status !== 429) throw error;
      const delay = Math.max(1_100, (error.retryAfterSeconds ?? 30) * 1_000);
      assertTelegramDeadline(deadline, Date.now() + delay);
      await wait(delay);
    }
  }
}
