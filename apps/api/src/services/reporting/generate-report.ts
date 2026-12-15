import Groq from 'groq-sdk';
import { Prisma, ReportStatus } from '../../generated/prisma/client.js';
import { z } from 'zod';
import { sessionWindowForDate } from '@esi/shared';
import { config } from '../../config.js';
import { prisma } from '../../database/prisma.js';
import { jsonSafe } from '../../utils/json.js';

const reportSchema = z.object({
  marketOverview: z.string(),
  openInterestAnalysis: z.string(),
  cvdAnalysis: z.string(),
  fundingRateAnalysis: z.string(),
  orderBookAnalysis: z.string(),
  positioningAnalysis: z.string(),
  liquidationAnalysis: z.string(),
  historicalComparison: z.string(),
  crossMetricRelationships: z.string(),
  unusualMarketBehavior: z.string(),
  uncertaintyAndDataQuality: z.string(),
  finalMarketResearchSummary: z.string(),
});

const REPORT_SYSTEM_PROMPT = `Write an evidence-bound ETH research report using only the supplied database JSON. Every quantitative claim must match that JSON.
Do not predict price, recommend trades, infer causality, or invent missing information. Explicitly state data gaps and limited sample size.
Use "Aggregated Taker CVD" for the five-minute Binance taker-volume metric. Funding is event-driven and is not proof of positioning dominance.
Order-book snapshots are transient visible liquidity, not guaranteed executions.
For positioningAnalysis, evaluate Top Trader (Whales) vs Global Account (Retail) long/short ratios and the resulting Smart Money Divergence.
For liquidationAnalysis, report total long vs short liquidations and identify any cascade or squeeze imbalance.
Return JSON only with exactly the requested twelve string fields.`;

export async function generateDailyReport(sessionId: string) {
  const session = await prisma.dailySessionSummary.findUnique({ where: { id: sessionId } });
  if (!session) throw new Error('Session not found');
  const date = session.sessionDate.toISOString().slice(0, 10);
  const window = sessionWindowForDate(date);
  const report = await prisma.dailyAiReport.upsert({
    where: { sessionId },
    create: { sessionId, deadline: window.deadline, groqModel: config.GROQ_MODEL, status: ReportStatus.GENERATING, missingDataWarnings: (session.missingData ?? []) as Prisma.InputJsonValue },
    update: { status: ReportStatus.GENERATING, failureReason: null, groqModel: config.GROQ_MODEL },
  });

  try {
    if (!config.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not configured');
    const historical = await prisma.dailySessionSummary.findMany({
      where: { symbol: config.MARKET_SYMBOL, sessionDate: { lt: session.sessionDate } },
      orderBy: { sessionDate: 'desc' },
      take: 20,
      select: {
        sessionDate: true,
        priceChangePercent: true,
        priceRangePercent: true,
        oiChangePercent: true,
        cumulativeDelta: true,
        normalizedDelta: true,
        latestFundingRate: true,
        averageFundingRate: true,
        fundingEventCount: true,
        obiAverage: true,
        obiSampleCount: true,
        topTraderLongShortRatio: true,
        smartMoneyDivergence: true,
        totalLongLiquidationUsd: true,
        totalShortLiquidationUsd: true,
        netLiquidationUsd: true,
        completeness: true,
        validity: true,
        missingData: true,
      },
    });
    const groq = new Groq({ apiKey: config.GROQ_API_KEY });
    const payload = JSON.stringify(jsonSafe({ session, historical }));
    const fields = Object.keys(reportSchema.shape);
    const request = {
      model: config.GROQ_MODEL,
      temperature: 0.1,
      max_completion_tokens: 3_500,
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: REPORT_SYSTEM_PROMPT },
        { role: 'user', content: `Produce the report with fields ${fields.join(', ')} from this verified payload:\n${payload}` },
      ],
      response_format: { type: 'json_object' },
    } as any;
    let completion: any;
    try {
      completion = await groq.chat.completions.create(request);
    } catch (error) {
      if (!(error instanceof Error) || !/response.format|json/i.test(error.message)) throw error;
      const { response_format: _ignored, ...fallback } = request;
      completion = await groq.chat.completions.create(fallback);
    }
    const content = completion.choices?.[0]?.message?.content;
    if (!content) throw new Error('Groq returned an empty report');
    const structured = reportSchema.parse(JSON.parse(content));
    const summary = structured.finalMarketResearchSummary;
    return await prisma.dailyAiReport.update({
      where: { id: report.id },
      data: { status: ReportStatus.PUBLISHED, publishedAt: new Date(), summary, structuredAnalysis: structured, historicalObservations: { sessionDates: historical.map((row) => row.sessionDate.toISOString().slice(0, 10)) } },
    });
  } catch (error) {
    await prisma.dailyAiReport.update({
      where: { id: report.id },
      data: { status: new Date() > window.deadline ? ReportStatus.FAILED : ReportStatus.DELAYED, failureReason: error instanceof Error ? error.message : String(error) },
    });
    throw error;
  }
}

export { reportSchema };
