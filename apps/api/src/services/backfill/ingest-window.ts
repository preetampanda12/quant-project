import type { SessionWindow } from '@esi/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../database/prisma.js';
import { binance } from '../binance/client.js';
import { config } from '../../config.js';
import { auditIntervalSeries, isAlignedInterval } from '../../validators/data-quality.js';

const ENDPOINTS = {
  candles: '/fapi/v1/klines',
  oi: '/futures/data/openInterestHist',
  taker: '/futures/data/takerlongshortRatio',
  funding: '/fapi/v1/fundingRate',
  topTrader: '/futures/data/topLongShortPositionRatio',
} as const;

function within(timestamp: number, window: SessionWindow) {
  return timestamp >= window.start.getTime() && timestamp < window.end.getTime();
}

export async function ingestHistoricalWindow(window: SessionWindow) {
  const startTime = window.start.getTime();
  const endTime = window.end.getTime() - 1;
  const settled = await Promise.allSettled([
    binance.getKlines(startTime, endTime),
    binance.getOpenInterestHistory(startTime, endTime),
    binance.getTakerVolume(startTime, endTime),
    binance.getFundingHistory(startTime, endTime),
    binance.getTopTraderPositionRatio(startTime, endTime),
    binance.getGlobalAccountRatio(startTime, endTime),
  ]);
  const errors: string[] = [];

  const candles = settled[0].status === 'fulfilled' ? settled[0].value.filter((row) => within(row[0], window) && isAlignedInterval(row[0], window) && row[6] <= endTime) : [];
  if (settled[0].status === 'rejected') errors.push(`candles: ${String(settled[0].reason)}`);
  const oi = settled[1].status === 'fulfilled' ? settled[1].value.filter((row) => within(row.timestamp, window) && isAlignedInterval(row.timestamp, window)) : [];
  if (settled[1].status === 'rejected') errors.push(`open interest: ${String(settled[1].reason)}`);
  const taker = settled[2].status === 'fulfilled' ? settled[2].value.filter((row) => within(row.timestamp, window) && isAlignedInterval(row.timestamp, window)) : [];
  if (settled[2].status === 'rejected') errors.push(`taker volume: ${String(settled[2].reason)}`);
  const funding = settled[3].status === 'fulfilled' ? settled[3].value.filter((row) => within(row.fundingTime, window)) : [];
  if (settled[3].status === 'rejected') errors.push(`funding: ${String(settled[3].reason)}`);
  const topTrader = settled[4].status === 'fulfilled' ? settled[4].value.filter((row) => within(row.timestamp, window) && isAlignedInterval(row.timestamp, window)) : [];
  if (settled[4].status === 'rejected') errors.push(`top trader ratio: ${String(settled[4].reason)}`);
  const globalAccount = settled[5].status === 'fulfilled' ? settled[5].value.filter((row) => within(row.timestamp, window) && isAlignedInterval(row.timestamp, window)) : [];
  if (settled[5].status === 'rejected') errors.push(`global account ratio: ${String(settled[5].reason)}`);

  const globalMap = new Map(globalAccount.map((g) => [g.timestamp, g]));
  const positioningData = topTrader.map((row) => {
    const g = globalMap.get(row.timestamp);
    return {
      symbol: config.MARKET_SYMBOL,
      interval: '5m',
      timestamp: new Date(row.timestamp),
      topLongRatio: new Prisma.Decimal(row.longAccount),
      topShortRatio: new Prisma.Decimal(row.shortAccount),
      topLongShortRatio: new Prisma.Decimal(row.longShortRatio),
      globalLongRatio: g ? new Prisma.Decimal(g.longAccount) : null,
      globalShortRatio: g ? new Prisma.Decimal(g.shortAccount) : null,
      globalLongShortRatio: g ? new Prisma.Decimal(g.longShortRatio) : null,
      sourceEndpoint: ENDPOINTS.topTrader,
    };
  });

  await prisma.$transaction([
    prisma.marketCandle5m.createMany({ skipDuplicates: true, data: candles.map((row) => ({
      symbol: config.MARKET_SYMBOL, interval: '5m', openTime: new Date(row[0]), closeTime: new Date(row[6]),
      open: new Prisma.Decimal(row[1]), high: new Prisma.Decimal(row[2]), low: new Prisma.Decimal(row[3]), close: new Prisma.Decimal(row[4]),
      volume: new Prisma.Decimal(row[5]), quoteVolume: new Prisma.Decimal(row[7]), tradeCount: row[8],
      takerBuyBaseVolume: new Prisma.Decimal(row[9]), takerBuyQuoteVolume: new Prisma.Decimal(row[10]), sourceEndpoint: ENDPOINTS.candles,
    })) }),
    prisma.openInterest5m.createMany({ skipDuplicates: true, data: oi.map((row) => ({
      symbol: config.MARKET_SYMBOL, interval: '5m', timestamp: new Date(row.timestamp),
      baseAssetOi: new Prisma.Decimal(row.sumOpenInterest), quoteValueOi: new Prisma.Decimal(row.sumOpenInterestValue), sourceEndpoint: ENDPOINTS.oi,
    })) }),
    prisma.takerVolume5m.createMany({ skipDuplicates: true, data: taker.map((row) => ({
      symbol: config.MARKET_SYMBOL, interval: '5m', timestamp: new Date(row.timestamp),
      buyVolume: new Prisma.Decimal(row.buyVol), sellVolume: new Prisma.Decimal(row.sellVol), buySellRatio: new Prisma.Decimal(row.buySellRatio),
      delta: new Prisma.Decimal(row.buyVol).sub(new Prisma.Decimal(row.sellVol)), sourceEndpoint: ENDPOINTS.taker,
    })) }),
    prisma.fundingEvent.createMany({ skipDuplicates: true, data: funding.map((row) => ({
      symbol: config.MARKET_SYMBOL, fundingTime: new Date(row.fundingTime), fundingRate: new Prisma.Decimal(row.fundingRate),
      markPrice: row.markPrice ? new Prisma.Decimal(row.markPrice) : null, sourceEndpoint: ENDPOINTS.funding,
    })) }),
    prisma.topTraderRatio5m.createMany({ skipDuplicates: true, data: positioningData }),
  ]);
  return {
    candles: candles.length, oi: oi.length, taker: taker.length, funding: funding.length, positioning: positioningData.length, errors,
    quality: {
      candles: auditIntervalSeries(candles.map((row) => row[0]), window),
      oi: auditIntervalSeries(oi.map((row) => row.timestamp), window),
      taker: auditIntervalSeries(taker.map((row) => row.timestamp), window),
    },
  };
}
