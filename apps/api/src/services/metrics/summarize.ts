import { Prisma, SessionStatus } from '../../generated/prisma/client.js';
import {
  EXPECTED_FIVE_MINUTE_INTERVALS,
  EXPECTED_ORDER_BOOK_SNAPSHOTS,
  OBSERVATION_WINDOW_NAME,
  coverage,
  cumulativeVolumeDelta,
  fundingMetrics,
  liquidationMetrics,
  nearestSessions,
  openInterestMetrics,
  orderBookSessionMetrics,
  percentileRank,
  positioningMetrics,
  priceMetrics,
  type ComparableSession,
  type SessionWindow,
} from '@esi/shared';
import { prisma } from '../../database/prisma.js';
import { toNumber } from '../../utils/json.js';
import { config } from '../../config.js';

const decimal = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value)
  ? null
  : new Prisma.Decimal(value.toString());

export async function summarizeSession(window: SessionWindow, sourceType: 'BACKFILLED' | 'LIVE') {
  const range = { gte: window.start, lt: window.end };
  const [candles, oi, taker, funding, orderBook, topTraderRatios, forcedLiquidations] = await Promise.all([
    prisma.marketCandle5m.findMany({ where: { symbol: config.MARKET_SYMBOL, openTime: range }, orderBy: { openTime: 'asc' } }),
    prisma.openInterest5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: range }, orderBy: { timestamp: 'asc' } }),
    prisma.takerVolume5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: range }, orderBy: { timestamp: 'asc' } }),
    prisma.fundingEvent.findMany({ where: { symbol: config.MARKET_SYMBOL, fundingTime: range }, orderBy: { fundingTime: 'asc' } }),
    prisma.orderBookSnapshot.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: range }, orderBy: { timestamp: 'asc' } }),
    prisma.topTraderRatio5m.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: range }, orderBy: { timestamp: 'asc' } }),
    prisma.forcedLiquidation.findMany({ where: { symbol: config.MARKET_SYMBOL, timestamp: range }, orderBy: { timestamp: 'asc' } }),
  ]);

  const price = priceMetrics(candles.map((row) => ({
    timestamp: row.openTime,
    open: row.open.toNumber(), high: row.high.toNumber(), low: row.low.toNumber(), close: row.close.toNumber(),
  })));
  const oiMetrics = openInterestMetrics(oi.map((row) => ({
    timestamp: row.timestamp, baseAsset: row.baseAssetOi.toNumber(), quoteValue: row.quoteValueOi.toNumber(),
  })), price?.changePercent);
  const cvd = cumulativeVolumeDelta(taker.map((row) => ({
    timestamp: row.timestamp, buyVolume: row.buyVolume.toNumber(), sellVolume: row.sellVolume.toNumber(),
  })));
  const fundingResult = fundingMetrics(funding.map((row) => ({ timestamp: row.fundingTime, rate: row.fundingRate.toNumber() })));
  const expectedOrderBook = sourceType === 'LIVE' && Date.now() < window.end.getTime()
    ? Math.max(1, Math.floor((Date.now() - window.start.getTime()) / (config.ORDERBOOK_POLL_SECONDS * 1000)))
    : EXPECTED_ORDER_BOOK_SNAPSHOTS;
  const obi = orderBookSessionMetrics(orderBook.map((row) => ({
    timestamp: row.timestamp,
    bidNotional: row.bidNotional.toNumber(),
    askNotional: row.askNotional.toNumber(),
    imbalance: row.imbalance?.toNumber() ?? null,
  })), expectedOrderBook);

  const positioning = positioningMetrics(topTraderRatios.map((row) => ({
    timestamp: row.timestamp,
    topLongRatio: row.topLongRatio.toNumber(),
    topShortRatio: row.topShortRatio.toNumber(),
    topLongShortRatio: row.topLongShortRatio.toNumber(),
    globalLongRatio: row.globalLongRatio?.toNumber() ?? null,
    globalShortRatio: row.globalShortRatio?.toNumber() ?? null,
    globalLongShortRatio: row.globalLongShortRatio?.toNumber() ?? null,
  })));

  const liquidations = liquidationMetrics(forcedLiquidations.map((row) => ({
    timestamp: row.timestamp,
    side: row.side as 'BUY' | 'SELL',
    liquidatedSide: row.liquidatedSide as 'LONG' | 'SHORT',
    price: row.price.toNumber(),
    quantity: row.quantity.toNumber(),
    notionalUsd: row.notionalUsd.toNumber(),
  })));

  const candleCoverage = coverage(candles.length, EXPECTED_FIVE_MINUTE_INTERVALS);
  const oiCoverage = coverage(oi.length, EXPECTED_FIVE_MINUTE_INTERVALS);
  const takerCoverage = coverage(taker.length, EXPECTED_FIVE_MINUTE_INTERVALS);
  const completeness = (candleCoverage + oiCoverage + takerCoverage) / 3;
  const missingData: string[] = [];
  if (candleCoverage < 100) missingData.push(`Candles: ${candles.length}/${EXPECTED_FIVE_MINUTE_INTERVALS} intervals available.`);
  if (oiCoverage < 100) missingData.push(`Open interest: ${oi.length}/${EXPECTED_FIVE_MINUTE_INTERVALS} intervals available.`);
  if (takerCoverage < 100) missingData.push(`Taker volume: ${taker.length}/${EXPECTED_FIVE_MINUTE_INTERVALS} intervals available.`);
  if (!obi) missingData.push(sourceType === 'BACKFILLED'
    ? 'Historical order book data unavailable — live collection begins after system activation.'
    : 'No valid order-book snapshots have been collected for this session yet.');

  const coreAvailable = [price, oiMetrics, cvd].filter(Boolean).length;
  const status: SessionStatus = coreAvailable === 0
    ? SessionStatus.UNAVAILABLE
    : completeness >= 95 ? SessionStatus.COMPLETE : SessionStatus.PARTIAL;
  const priceCvdDivergence = price?.changePercent !== null && price?.changePercent !== undefined && cvd?.normalizedDelta !== null && cvd?.normalizedDelta !== undefined
    ? Math.sign(price.changePercent) !== Math.sign(cvd.normalizedDelta) ? Math.abs(price.changePercent) + Math.abs(cvd.normalizedDelta * 100) : 0
    : null;

  const summary = await prisma.dailySessionSummary.upsert({
    where: { symbol_sessionDate_windowName: { symbol: config.MARKET_SYMBOL, sessionDate: window.start, windowName: OBSERVATION_WINDOW_NAME } },
    create: {
      symbol: config.MARKET_SYMBOL, sessionDate: window.start, windowName: OBSERVATION_WINDOW_NAME,
      windowStart: window.start, windowEnd: window.end, sourceType, status,
      priceOpen: decimal(price?.open), priceHigh: decimal(price?.high), priceLow: decimal(price?.low), priceClose: decimal(price?.close),
      priceChangePercent: decimal(price?.changePercent), priceRangePercent: decimal(price?.rangePercent), closeLocation: decimal(price?.closeLocation),
      oiStart: decimal(oiMetrics?.start), oiEnd: decimal(oiMetrics?.end), oiMax: decimal(oiMetrics?.max), oiMin: decimal(oiMetrics?.min),
      oiChange: decimal(oiMetrics?.change), oiChangeQuote: decimal(oiMetrics?.changeQuote), oiChangePercent: decimal(oiMetrics?.changePercent),
      oiPriceClassification: oiMetrics?.classification,
      totalTakerBuy: decimal(cvd?.totalBuy), totalTakerSell: decimal(cvd?.totalSell), cumulativeDelta: decimal(cvd?.cumulativeDelta),
      normalizedDelta: decimal(cvd?.normalizedDelta), priceCvdDivergence: decimal(priceCvdDivergence),
      latestFundingRate: decimal(fundingResult?.latest), averageFundingRate: decimal(fundingResult?.average), fundingEventCount: fundingResult?.events.length ?? 0,
      obiAverage: decimal(obi?.average), obiMedian: decimal(obi?.median), obiMax: decimal(obi?.max), obiMin: decimal(obi?.min), obiLatest: decimal(obi?.latest),
      obiSampleCount: obi?.sampleCount ?? 0, obiCoverage: decimal(obi?.coveragePercent),
      topTraderLongEnd: decimal(positioning?.topLongEnd),
      topTraderShortEnd: decimal(positioning?.topShortEnd),
      topTraderLongShortRatio: decimal(positioning?.topLongShortRatio),
      globalLongEnd: decimal(positioning?.globalLongEnd),
      globalShortEnd: decimal(positioning?.globalShortEnd),
      globalLongShortRatio: decimal(positioning?.globalLongShortRatio),
      smartMoneyDivergence: decimal(positioning?.smartMoneyDivergence),
      totalLongLiquidationUsd: decimal(liquidations?.totalLongUsd),
      totalShortLiquidationUsd: decimal(liquidations?.totalShortUsd),
      netLiquidationUsd: decimal(liquidations?.netUsd),
      liquidationEventCount: liquidations?.eventCount ?? 0,
      candleCoverage: decimal(candleCoverage)!, oiCoverage: decimal(oiCoverage)!, takerCoverage: decimal(takerCoverage)!,
      completeness: decimal(completeness)!, validity: decimal(coreAvailable / 3 * 100)!,
      statisticalConfidence: 'LIMITED', missingData, finalizedAt: Date.now() >= window.end.getTime() ? new Date() : null,
    },
    update: {
      sourceType, status,
      priceOpen: decimal(price?.open), priceHigh: decimal(price?.high), priceLow: decimal(price?.low), priceClose: decimal(price?.close),
      priceChangePercent: decimal(price?.changePercent), priceRangePercent: decimal(price?.rangePercent), closeLocation: decimal(price?.closeLocation),
      oiStart: decimal(oiMetrics?.start), oiEnd: decimal(oiMetrics?.end), oiMax: decimal(oiMetrics?.max), oiMin: decimal(oiMetrics?.min),
      oiChange: decimal(oiMetrics?.change), oiChangeQuote: decimal(oiMetrics?.changeQuote), oiChangePercent: decimal(oiMetrics?.changePercent),
      oiPriceClassification: oiMetrics?.classification,
      totalTakerBuy: decimal(cvd?.totalBuy), totalTakerSell: decimal(cvd?.totalSell), cumulativeDelta: decimal(cvd?.cumulativeDelta),
      normalizedDelta: decimal(cvd?.normalizedDelta), priceCvdDivergence: decimal(priceCvdDivergence),
      latestFundingRate: decimal(fundingResult?.latest), averageFundingRate: decimal(fundingResult?.average), fundingEventCount: fundingResult?.events.length ?? 0,
      obiAverage: decimal(obi?.average), obiMedian: decimal(obi?.median), obiMax: decimal(obi?.max), obiMin: decimal(obi?.min), obiLatest: decimal(obi?.latest),
      obiSampleCount: obi?.sampleCount ?? 0, obiCoverage: decimal(obi?.coveragePercent),
      topTraderLongEnd: decimal(positioning?.topLongEnd),
      topTraderShortEnd: decimal(positioning?.topShortEnd),
      topTraderLongShortRatio: decimal(positioning?.topLongShortRatio),
      globalLongEnd: decimal(positioning?.globalLongEnd),
      globalShortEnd: decimal(positioning?.globalShortEnd),
      globalLongShortRatio: decimal(positioning?.globalLongShortRatio),
      smartMoneyDivergence: decimal(positioning?.smartMoneyDivergence),
      totalLongLiquidationUsd: decimal(liquidations?.totalLongUsd),
      totalShortLiquidationUsd: decimal(liquidations?.totalShortUsd),
      netLiquidationUsd: decimal(liquidations?.netUsd),
      liquidationEventCount: liquidations?.eventCount ?? 0,
      candleCoverage: decimal(candleCoverage)!, oiCoverage: decimal(oiCoverage)!, takerCoverage: decimal(takerCoverage)!,
      completeness: decimal(completeness)!, validity: decimal(coreAvailable / 3 * 100)!, missingData,
      finalizedAt: Date.now() >= window.end.getTime() ? new Date() : null,
    },
  });

  await enrichHistoricalComparisons(summary.id);
  return summary;
}

function comparable(row: Awaited<ReturnType<typeof prisma.dailySessionSummary.findFirst>>): ComparableSession | null {
  if (!row) return null;
  return {
    id: row.id,
    sessionDate: row.sessionDate.toISOString().slice(0, 10),
    priceRangePercent: toNumber(row.priceRangePercent), closeLocation: toNumber(row.closeLocation),
    oiChangePercent: toNumber(row.oiChangePercent), normalizedDelta: toNumber(row.normalizedDelta), obiAverage: toNumber(row.obiAverage),
  };
}

async function enrichHistoricalComparisons(summaryId: string) {
  const [currentRow, historicalRows] = await Promise.all([
    prisma.dailySessionSummary.findUnique({ where: { id: summaryId } }),
    prisma.dailySessionSummary.findMany({
      where: { symbol: config.MARKET_SYMBOL, id: { not: summaryId }, status: { in: [SessionStatus.COMPLETE, SessionStatus.PARTIAL] } },
      orderBy: { sessionDate: 'desc' }, take: 100,
    }),
  ]);
  const current = comparable(currentRow);
  const history = historicalRows.map(comparable).filter((value): value is ComparableSession => Boolean(value));
  if (!current) return;
  const ranks = {
    priceRangePercent: current.priceRangePercent === null ? null : percentileRank(current.priceRangePercent, history.map((r) => r.priceRangePercent).filter((v): v is number => v !== null)),
    oiChangePercent: current.oiChangePercent === null ? null : percentileRank(current.oiChangePercent, history.map((r) => r.oiChangePercent).filter((v): v is number => v !== null)),
    normalizedDelta: current.normalizedDelta === null ? null : percentileRank(current.normalizedDelta, history.map((r) => r.normalizedDelta).filter((v): v is number => v !== null)),
  };
  await prisma.dailySessionSummary.update({
    where: { id: summaryId },
    data: { historicalRanks: ranks, similarSessions: nearestSessions(current, history) },
  });
}
