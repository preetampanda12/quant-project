import { SessionStatus } from '../../generated/prisma/client.js';
import { z } from 'zod';
import { config } from '../../config.js';
import { prisma } from '../../database/prisma.js';
import { jsonSafe } from '../../utils/json.js';

const dateArgument = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const recentArgument = z.object({ limit: z.number().int().min(1).max(100).default(20) });
const compareArgument = z.object({ dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(2).max(10) });
const newsArgument = z.object({
  limit: z.number().int().min(1).max(10).default(6),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minImpact: z.number().int().min(0).max(100).default(0),
});

const summarySelect = {
  id: true, sessionDate: true, windowStart: true, windowEnd: true, status: true, sourceType: true,
  priceOpen: true, priceHigh: true, priceLow: true, priceClose: true, priceChangePercent: true, priceRangePercent: true, closeLocation: true,
  oiStart: true, oiEnd: true, oiChange: true, oiChangeQuote: true, oiChangePercent: true, oiPriceClassification: true,
  totalTakerBuy: true, totalTakerSell: true, cumulativeDelta: true, normalizedDelta: true,
  latestFundingRate: true, averageFundingRate: true, fundingEventCount: true,
  obiAverage: true, obiLatest: true, obiSampleCount: true, obiCoverage: true,
  topTraderLongEnd: true, topTraderShortEnd: true, topTraderLongShortRatio: true,
  globalLongEnd: true, globalShortEnd: true, globalLongShortRatio: true, smartMoneyDivergence: true,
  totalLongLiquidationUsd: true, totalShortLiquidationUsd: true, netLiquidationUsd: true, liquidationEventCount: true,
  candleCoverage: true, oiCoverage: true, takerCoverage: true, completeness: true, validity: true,
  missingData: true, historicalRanks: true, similarSessions: true,
} as const;

function dateRange(date: string) {
  const start = new Date(`${date}T00:00:00.000Z`);
  return { gte: start, lt: new Date(start.getTime() + 86_400_000) };
}

function istDateRange(date: string) {
  const start = new Date(`${date}T00:00:00+05:30`);
  return { gte: start, lt: new Date(start.getTime() + 86_400_000) };
}

function currentAndPreviousIstRange(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  const today = `${value('year')}-${value('month')}-${value('day')}`;
  const todayStart = new Date(`${today}T00:00:00+05:30`);
  return { gte: new Date(todayStart.getTime() - 86_400_000), lte: now };
}

const newsSelect = {
  id: true, title: true, canonicalUrl: true, sourceName: true, sourceType: true, publishedAt: true,
  eventType: true, sentiment: true, impactHorizon: true, impactScore: true, confidence: true,
  aiSummary: true, aiRationale: true, aiAnalyzedAt: true, marketConfirmation: true, marketEvidence: true,
  credibilityScore: true,
} as const;

export const groqTools = [
  { type: 'function', function: { name: 'get_current_session', description: 'Get the current or latest ETH observation session and verified summary metrics.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'get_session_by_date', description: 'Get one verified session by YYYY-MM-DD observation date.', parameters: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_recent_sessions', description: 'Get recent completed or partial sessions.', parameters: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } }, required: ['limit'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_open_interest_metrics', description: 'Get verified open-interest summary and 5-minute observations for a date.', parameters: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_cvd_metrics', description: 'Get Aggregated Taker CVD summary and interval observations for a date.', parameters: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_funding_metrics', description: 'Get confirmed event-driven funding observations for a date.', parameters: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_order_book_metrics', description: 'Get genuine system-collected order-book metrics for a date. May be unavailable for backfilled sessions.', parameters: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_positioning_metrics', description: 'Get Top Trader (Smart Money/Whales) vs Retail Long/Short ratio, positioning divergence, and 5-minute positioning shifts for a date.', parameters: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_liquidation_metrics', description: 'Get forced liquidations data (Long vs Short liquidation volumes, cascade events, squeeze bias) for a date.', parameters: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'], additionalProperties: false } } },
  { type: 'function', function: { name: 'compare_sessions', description: 'Compare two to ten specific verified sessions.', parameters: { type: 'object', properties: { dates: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 10 } }, required: ['dates'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_historical_statistics', description: 'Get recent sessions for historical rankings and descriptive statistics.', parameters: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } }, required: ['limit'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_latest_news_intelligence', description: 'Get evidence-linked ETH news intelligence: original source URLs, AI summaries, event types, sentiment, impact/confidence, market confirmation, and deterministic Price/OI/CVD/Funding/Liquidation evidence. Use this for every news, headline, announcement, event, or news-report question.', parameters: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 10, default: 6 }, date: { type: 'string', description: 'Optional YYYY-MM-DD publication date' }, minImpact: { type: 'integer', minimum: 0, maximum: 100, default: 0 } }, additionalProperties: false } } },
  { type: 'function', function: { name: 'get_market_bias_context', description: 'Get the complete verified context required for a BULLISH, BEARISH, or SIDEWAYS research outlook: latest session metrics plus ETH news published today or the previous IST calendar day. Use for directional bias, outlook, scenario, or price-direction questions.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
] as const;

export async function executeGroqTool(name: string, rawArguments: unknown) {
  switch (name) {
    case 'get_current_session':
      return jsonSafe(await prisma.dailySessionSummary.findFirst({ orderBy: { sessionDate: 'desc' }, select: summarySelect }));
    case 'get_session_by_date': {
      const { date } = dateArgument.parse(rawArguments);
      return jsonSafe(await prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) }, select: summarySelect }));
    }
    case 'get_recent_sessions':
    case 'get_historical_statistics': {
      const { limit } = recentArgument.parse(rawArguments);
      return jsonSafe(await prisma.dailySessionSummary.findMany({
        where: { symbol: config.MARKET_SYMBOL, status: { in: [SessionStatus.COMPLETE, SessionStatus.PARTIAL] } },
        orderBy: { sessionDate: 'desc' }, take: limit, select: summarySelect,
      }));
    }
    case 'get_open_interest_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      const [summary, points] = await Promise.all([
        prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) }, select: summarySelect }),
        prisma.openInterest5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      ]);
      return jsonSafe({ summary, points });
    }
    case 'get_cvd_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      const [summary, points] = await Promise.all([
        prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) }, select: summarySelect }),
        prisma.takerVolume5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      ]);
      return jsonSafe({ label: 'Aggregated Taker CVD', summary, points });
    }
    case 'get_funding_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      return jsonSafe(await prisma.fundingEvent.findMany({ where: { symbol: config.MARKET_SYMBOL, fundingTime: dateRange(date) }, orderBy: { fundingTime: 'asc' } }));
    }
    case 'get_order_book_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      const points = await prisma.orderBookSnapshot.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } });
      return jsonSafe(points.length ? points : { status: 'UNAVAILABLE', reason: 'Historical order book data unavailable — live collection begins after system activation.' });
    }
    case 'get_positioning_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      const [summary, points] = await Promise.all([
        prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) }, select: summarySelect }),
        prisma.topTraderRatio5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      ]);
      return jsonSafe({ summary, points });
    }
    case 'get_liquidation_metrics': {
      const { date } = dateArgument.parse(rawArguments);
      const [summary, events] = await Promise.all([
        prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL, sessionDate: dateRange(date) }, select: summarySelect }),
        prisma.forcedLiquidation.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: dateRange(date) }, orderBy: { timestamp: 'asc' } }),
      ]);
      return jsonSafe({ summary, events });
    }
    case 'compare_sessions': {
      const { dates } = compareArgument.parse(rawArguments);
      return jsonSafe(await prisma.dailySessionSummary.findMany({ where: { symbol: config.MARKET_SYMBOL, sessionDate: { in: dates.map((date) => new Date(`${date}T00:00:00.000Z`)) } }, orderBy: { sessionDate: 'asc' }, select: summarySelect }));
    }
    case 'get_latest_news_intelligence': {
      const { limit, date, minImpact } = newsArgument.parse(rawArguments);
      const where = {
        relevanceScore: { gte: 0.3 },
        publishedAt: date ? istDateRange(date) : currentAndPreviousIstRange(),
        ...(minImpact ? { impactScore: { gte: minImpact } } : {}),
      };
      const [articles, total] = await Promise.all([
        prisma.newsArticle.findMany({
          where,
          orderBy: [{ impactScore: { sort: 'desc', nulls: 'last' } }, { publishedAt: 'desc' }],
          take: limit,
          select: newsSelect,
        }),
        prisma.newsArticle.count({ where }),
      ]);
      return jsonSafe({ total, filters: { date: date ?? null, minImpact }, articles });
    }
    case 'get_market_bias_context': {
      const [session, news] = await Promise.all([
        prisma.dailySessionSummary.findFirst({ where: { symbol: config.MARKET_SYMBOL }, orderBy: { sessionDate: 'desc' }, select: summarySelect }),
        prisma.newsArticle.findMany({
          where: { relevanceScore: { gte: 0.3 }, publishedAt: currentAndPreviousIstRange() },
          orderBy: [{ impactScore: { sort: 'desc', nulls: 'last' } }, { publishedAt: 'desc' }],
          take: 5,
          select: newsSelect,
        }),
      ]);
      return jsonSafe({ session, news, newsWindow: 'Current and previous Asia/Kolkata calendar day', generatedAt: new Date() });
    }
    default:
      throw new Error(`Tool is not authorized: ${name}`);
  }
}
