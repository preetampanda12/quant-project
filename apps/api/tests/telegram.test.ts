import { describe, expect, it, vi } from 'vitest';
import { sendTelegramMessage, sendTelegramWithRetry, splitTelegramText, TelegramDeliveryUncertainError } from '../src/services/telegram/client.js';
import { telegramAnalysisSchema } from '../src/services/telegram/daily-briefing.js';
import { resolveTelegramJobDate, telegramDeadline, TelegramDeadlineError } from '../src/services/telegram/policy.js';
import { describeTelegramNewsHealth } from '../src/services/telegram/news-health.js';

describe('Telegram delivery boundaries', () => {
  it('splits a detailed report within Telegram limits without breaking unicode', () => {
    const text = `Daily report\n${'ETH bullish 🟢 '.repeat(900)}`;
    const chunks = splitTelegramText(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 3900)).toBe(true);
    expect(chunks.join('').replaceAll('\n', '')).toBe(text.trim().replaceAll('\n', ''));
    expect(chunks.every((chunk) => !chunk.includes('\uFFFD'))).toBe(true);
  });

  it('sends plain text to the intended chat and records the acknowledgement', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 })) as unknown as typeof fetch;
    await expect(sendTelegramMessage('test-token', '123', 'report', fetcher)).resolves.toBe(42);
    const request = vi.mocked(fetcher).mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({ chat_id: '123', text: 'report' });
  });

  it('marks network failures uncertain and does not expose the bot token', async () => {
    const fetcher = vi.fn(async () => { throw new Error('https://api.telegram.org/botsecret-token/sendMessage failed'); }) as unknown as typeof fetch;
    await expect(sendTelegramMessage('secret-token', '123', 'report', fetcher)).rejects.toBeInstanceOf(TelegramDeliveryUncertainError);
    await expect(sendTelegramMessage('secret-token', '123', 'report', fetcher)).rejects.not.toThrow('secret-token');
  });

  it('rejects unknown bias and incomplete AI output', () => {
    expect(telegramAnalysisSchema.safeParse({ marketBias: 'BUY NOW', confidence: 110 }).success).toBe(false);
    expect(telegramAnalysisSchema.safeParse({ marketBias: 'BULLISH', confidence: 65 }).success).toBe(false);
  });

  it('binds delayed jobs to their original scheduled date, including across UTC midnight', () => {
    const planned = Date.parse('2026-10-20T12:20:00Z');
    const job = { data: {}, timestamp: Date.parse('2026-10-19T12:20:00Z'), opts: { prevMillis: planned } };
    expect(resolveTelegramJobDate(job)).toEqual({ sessionDate: '2026-10-20', scheduledFor: new Date(planned).toISOString() });
    expect(resolveTelegramJobDate({ ...job, data: { sessionDate: '2026-10-18' } }).sessionDate).toBe('2026-10-18');
    expect(telegramDeadline('2026-10-20').toISOString()).toBe('2026-10-20T12:30:00.000Z');
    expect(() => telegramDeadline('2026-02-30')).toThrow();
    expect(resolveTelegramJobDate({ data: {}, timestamp: Date.parse('2026-10-19T23:00:00Z'), opts: {} }).sessionDate).toBe('2026-10-20');
  });

  it('paces sends and honors Telegram retry_after without resending acknowledged messages', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, parameters: { retry_after: 42 } }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), { status: 200 }));
    const wait = vi.fn(async () => {});
    await expect(sendTelegramWithRetry('token', '123', 'report', new Date(Date.now() + 300_000), { fetcher, wait })).resolves.toBe(99);
    expect(wait.mock.calls).toEqual([[1100], [42000]]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not send after cutoff or wait through a rate limit beyond cutoff', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ ok: false, parameters: { retry_after: 3600 } }), { status: 429 }));
    const wait = vi.fn(async () => {});
    await expect(sendTelegramWithRetry('token', '123', 'report', new Date(Date.now() + 100_000), { fetcher, wait })).rejects.toBeInstanceOf(TelegramDeadlineError);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(wait).toHaveBeenCalledTimes(1);
    fetcher.mockClear();
    await expect(sendTelegramMessage('token', '123', 'report', fetcher, new Date(Date.now() + 5_000))).rejects.toBeInstanceOf(TelegramDeadlineError);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('makes failed refreshes, stale sources, and unanalyzed headlines visible', () => {
    const health = describeTelegramNewsHealth({ sources: [{ source: 'sec', error: 'offline' }], analysis: { error: 'Groq down' } },
      [{ dataset: 'news_sec', lastSuccessAt: new Date(0), lastError: 'offline' }], [{ aiAnalyzedAt: null }]);
    expect(health.warnings.join(' ')).toContain('refresh failed');
    expect(health.warnings.join(' ')).toContain('AI analysis failed');
    expect(health.warnings.join(' ')).toContain('headline evidence only');
    expect(health.pendingArticleAnalysis).toBe(1);
  });
});
