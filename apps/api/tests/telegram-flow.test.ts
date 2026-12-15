import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(), send: vi.fn(),
  db: {
    telegramDelivery: { upsert: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
    dailySessionSummary: { findFirst: vi.fn() }, dailyAiReport: { findFirst: vi.fn() },
    newsArticle: { findMany: vi.fn() }, ingestionCheckpoint: { findMany: vi.fn() },
  },
}));
vi.mock('../src/config.js', () => ({ config: { GROQ_API_KEY: 'fake', GROQ_MODEL: 'test', MARKET_SYMBOL: 'ETHUSDT', TELEGRAM_BOT_TOKEN: 'fake', TELEGRAM_CHAT_ID: '123' } }));
vi.mock('../src/database/prisma.js', () => ({ prisma: mocks.db }));
vi.mock('groq-sdk', () => ({ default: class { chat = { completions: { create: mocks.create } }; } }));
vi.mock('../src/services/telegram/client.js', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/services/telegram/client.js')>(), sendTelegramWithRetry: mocks.send }));

import { deliverDailyTelegramBriefing } from '../src/services/telegram/daily-briefing.js';
import { splitTelegramText, TelegramDeliveryUncertainError, TelegramRejectedError } from '../src/services/telegram/client.js';
import { recoverTelegramDelivery } from '../src/services/telegram/recovery.js';

const analysis = {
  marketBias: 'SIDEWAYS', confidence: 55, executiveSummary: 'Mixed evidence.', priceAndStructure: 'Price structure limited.',
  derivativesAndFlow: 'OI and CVD conflict; funding unavailable.', positioningAndLiquidations: 'Positioning and liquidation coverage limited.',
  newsImpact: 'Source coverage degraded; news impact uncertain.', bullishScenario: 'If session high breaks.', bearishScenario: 'If session low breaks.',
  sidewaysScenario: 'If range persists.', invalidationAndRisks: 'Missing observations and news-source outage.',
};
let row: any;
const completion = (value: unknown) => ({ choices: [{ message: { content: JSON.stringify(value) } }] });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-20T12:20:00Z'));
  row = { id: 'delivery-1', symbol: 'ETHUSDT', sessionDate: new Date('2026-10-20T00:00:00Z'), status: 'GENERATING', reportText: null, bias: null, confidence: null, messageIds: [], failureReason: null };
  mocks.db.telegramDelivery.upsert.mockImplementation(async ({ update }) => { if ('failureReason' in update) row.failureReason = update.failureReason; return { ...row }; });
  mocks.db.telegramDelivery.update.mockImplementation(async ({ data }) => { Object.assign(row, data); return { ...row }; });
  mocks.db.telegramDelivery.findUnique.mockImplementation(async () => ({ ...row }));
  mocks.db.dailySessionSummary.findFirst.mockResolvedValue({ finalizedAt: new Date(), missingData: ['OBI missing'], completeness: 80, validity: 100, priceClose: 2384.32 });
  mocks.db.dailyAiReport.findFirst.mockResolvedValue(null);
  mocks.db.newsArticle.findMany.mockResolvedValue([{ title: 'Ethereum upgrade', description: 'Verified source description', articleContent: 'Detailed official source evidence', aiAnalyzedAt: null, publishedAt: new Date(), canonicalUrl: 'https://ethereum.org/story', sourceName: 'Ethereum', sentiment: null }]);
  mocks.db.ingestionCheckpoint.findMany.mockResolvedValue([{ dataset: 'news_sec', lastSuccessAt: null, lastError: 'offline' }]);
  mocks.create.mockResolvedValue(completion(analysis));
  mocks.send.mockImplementation(async () => mocks.send.mock.calls.length + 100);
});
afterEach(() => vi.useRealTimers());

describe('Telegram report lifecycle', () => {
  it('passes source text and health to AI and delivers explicit coverage warnings', async () => {
    const result = await deliverDailyTelegramBriefing('2026-10-20', { warning: 'Refresh failed; stored news only.' });
    expect(result.status).toBe('SENT');
    const request = mocks.create.mock.calls[0]![0];
    expect(request.messages[1].content).toContain('Detailed official source evidence');
    expect(request.messages[1].content).toContain('Refresh failed');
    expect(request.messages[1].content).toContain('maxLength');
    expect(row.reportText).toContain('Refresh failed; stored news only.');
    expect(row.reportText).toContain('$2,384.32');
    expect(row.reportText).toContain('80% / 100%');
    expect(row.messageIds.length).toBeGreaterThan(0);
    const sends = mocks.send.mock.calls.length;
    expect((await deliverDailyTelegramBriefing('2026-10-20')).status).toBe('ALREADY_SENT');
    expect(mocks.send).toHaveBeenCalledTimes(sends);
  });

  it('repairs invalid AI JSON against the complete schema before sending', async () => {
    mocks.create.mockReset().mockResolvedValueOnce(completion({ marketBias: 'BUY NOW' })).mockResolvedValueOnce(completion(analysis));
    expect((await deliverDailyTelegramBriefing('2026-10-20')).status).toBe('SENT');
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.create.mock.calls[1]![0].messages.at(-1).content).toContain('Repair');
  });

  it('does not send invalid AI output after the bounded repair attempt', async () => {
    mocks.create.mockResolvedValue(completion({ marketBias: 'BUY NOW' }));
    await expect(deliverDailyTelegramBriefing('2026-10-20')).rejects.toThrow('after repair');
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(row.status).toBe('FAILED');
  });

  it('expires overdue jobs without generating AI or sending', async () => {
    vi.setSystemTime(new Date('2026-10-22T04:00:00Z'));
    expect((await deliverDailyTelegramBriefing('2026-10-20')).status).toBe('EXPIRED');
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(row.status).toBe('EXPIRED');
  });

  it('keeps ambiguous sends and original failure reasons until verified recovery', async () => {
    row.reportText = 'Part one\n' + 'Long report '.repeat(500);
    mocks.send.mockReset().mockResolvedValueOnce(101).mockRejectedValueOnce(new TelegramDeliveryUncertainError('Connection interrupted'));
    await expect(deliverDailyTelegramBriefing('2026-10-20')).rejects.toThrow('Connection interrupted');
    expect(row.status).toBe('REVIEW_REQUIRED');
    expect(row.messageIds).toEqual([101]);
    await expect(deliverDailyTelegramBriefing('2026-10-20')).rejects.toThrow('uncertain');
    expect(row.failureReason).toBe('Connection interrupted');
    expect(mocks.send).toHaveBeenCalledTimes(2);
    await recoverTelegramDelivery(row.id, { confirmedNotReceived: true });
    expect(row.status).toBe('READY');
    expect(row.failureReason).toContain('Connection interrupted');
    mocks.send.mockReset().mockResolvedValue(102);
    expect((await deliverDailyTelegramBriefing('2026-10-20')).status).toBe('SENT');
    expect(mocks.send).toHaveBeenCalledTimes(splitTelegramText(row.reportText).length - 1);
    expect(mocks.send.mock.calls[0]![2]).toContain('Part 2/');
  });

  it('acknowledges a received last part without resending it, even after cutoff', async () => {
    row.status = 'SENDING'; row.reportText = 'One complete report'; row.failureReason = 'Worker stopped';
    vi.setSystemTime(new Date('2026-10-20T13:00:00Z'));
    await recoverTelegramDelivery(row.id, { messageId: 150 });
    expect(row.status).toBe('SENT');
    expect(row.messageIds).toEqual([150]);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('expires remaining parts after verified recovery beyond deadline', async () => {
    row.status = 'REVIEW_REQUIRED'; row.reportText = 'Incomplete report';
    vi.setSystemTime(new Date('2026-10-20T12:30:00Z'));
    await recoverTelegramDelivery(row.id, { confirmedNotReceived: true });
    expect(row.status).toBe('EXPIRED');
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('finishes a saved last acknowledgement after a crash without resending after cutoff', async () => {
    row.status = 'SENDING'; row.reportText = 'Already delivered report'; row.messageIds = [123];
    vi.setSystemTime(new Date('2026-10-20T13:00:00Z'));
    expect((await deliverDailyTelegramBriefing('2026-10-20')).status).toBe('ALREADY_SENT');
    expect(row.status).toBe('SENT');
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('resumes known rejections from the last saved part', async () => {
    row.reportText = 'Long report '.repeat(500);
    mocks.send.mockReset().mockResolvedValueOnce(101).mockRejectedValueOnce(new TelegramRejectedError(429, 30));
    await expect(deliverDailyTelegramBriefing('2026-10-20')).rejects.toThrow('429');
    expect(row.status).toBe('FAILED');
    mocks.send.mockReset().mockResolvedValue(102);
    await deliverDailyTelegramBriefing('2026-10-20');
    expect(mocks.send).toHaveBeenCalledTimes(splitTelegramText(row.reportText).length - 1);
    expect(mocks.send.mock.calls[0]![2]).toContain('Part 2/');
  });
});
