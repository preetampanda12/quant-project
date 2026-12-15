import { describe, expect, it } from 'vitest';
import { executeGroqTool, groqTools } from '../src/services/groq/tools.js';
import { reportSchema } from '../src/services/reporting/generate-report.js';

describe('AI safety and response validation', () => {
  it('rejects every non-allowlisted database tool', async () => {
    await expect(executeGroqTool('execute_sql', { query: 'DROP TABLE funding_events' })).rejects.toThrow('not authorized');
  });

  it('exposes a dedicated read-only news intelligence tool', () => {
    expect(groqTools.some((tool) => tool.function.name === 'get_latest_news_intelligence')).toBe(true);
  });

  it('requires all twelve report sections', () => {
    expect(() => reportSchema.parse({ marketOverview: 'Only one section' })).toThrow();
    expect(reportSchema.safeParse({
      marketOverview: 'a', openInterestAnalysis: 'b', cvdAnalysis: 'c', fundingRateAnalysis: 'd', orderBookAnalysis: 'e',
      positioningAnalysis: 'f', liquidationAnalysis: 'g', historicalComparison: 'h', crossMetricRelationships: 'i',
      unusualMarketBehavior: 'j', uncertaintyAndDataQuality: 'k', finalMarketResearchSummary: 'l',
    }).success).toBe(true);
  });
});
