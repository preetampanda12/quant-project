import { z } from 'zod';

const numericString = z.string().refine((value) => Number.isFinite(Number(value)), 'Expected a finite numeric string');

export const klineSchema = z.array(z.tuple([
  z.number(), numericString, numericString, numericString, numericString, numericString,
  z.number(), numericString, z.number(), numericString, numericString, z.string(),
]));

export const openInterestHistorySchema = z.array(z.object({
  symbol: z.string(),
  sumOpenInterest: numericString,
  sumOpenInterestValue: numericString,
  timestamp: z.number(),
}));

export const currentOpenInterestSchema = z.object({
  openInterest: numericString,
  symbol: z.string(),
  time: z.number(),
});

export const takerVolumeSchema = z.array(z.object({
  buySellRatio: numericString,
  buyVol: numericString,
  sellVol: numericString,
  timestamp: z.number(),
}));

export const fundingHistorySchema = z.array(z.object({
  symbol: z.string(),
  fundingTime: z.number(),
  fundingRate: numericString,
  markPrice: numericString.optional(),
}));

export const premiumIndexSchema = z.object({
  symbol: z.string(),
  markPrice: numericString,
  indexPrice: numericString,
  estimatedSettlePrice: numericString.optional(),
  lastFundingRate: numericString,
  interestRate: numericString.optional(),
  nextFundingTime: z.number(),
  time: z.number(),
});

export const depthSchema = z.object({
  lastUpdateId: z.number(),
  E: z.number().optional(),
  T: z.number().optional(),
  bids: z.array(z.tuple([numericString, numericString])),
  asks: z.array(z.tuple([numericString, numericString])),
});

export const topTraderRatioSchema = z.array(z.object({
  symbol: z.string(),
  longAccount: numericString,
  shortAccount: numericString,
  longShortRatio: numericString,
  timestamp: z.number(),
}));

