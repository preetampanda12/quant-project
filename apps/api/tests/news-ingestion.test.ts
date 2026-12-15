import { describe, expect, it } from 'vitest';
import { canonicalizeNewsUrl, classifyNewsEvent, cleanText, parseRssFeed, scoreNewsRelevance } from '../src/services/news/ingest.js';

describe('news ingestion boundaries', () => {
  it('normalizes RSS entries while preserving the evidence URL', () => {
    const items = parseRssFeed(`<?xml version="1.0"?><rss><channel><item>
      <title><![CDATA[Ethereum protocol upgrade announced]]></title>
      <link>https://example.com/story?utm_source=test&amp;id=7</link>
      <description><![CDATA[<p>Protocol details &amp; schedule.</p>]]></description>
      <pubDate>Tue, 20 Oct 2026 06:00:00 GMT</pubDate>
    </item></channel></rss>`, {
      id: 'ethereum_foundation', name: 'Ethereum Foundation', type: 'OFFICIAL', url: 'https://example.com/feed.xml',
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.url).toBe('https://example.com/story?id=7');
    expect(items[0]?.description).toBe('Protocol details & schedule.');
  });

  it('rejects unsafe URLs and strips tracking parameters', () => {
    expect(canonicalizeNewsUrl('javascript:alert(1)')).toBeNull();
    expect(canonicalizeNewsUrl('https://example.com/a?fbclid=x&q=eth')).toBe('https://example.com/a?q=eth');
  });

  it('scores and classifies deterministic ETH relevance', () => {
    const item = { sourceId: 'gdelt:example.com', title: 'SEC reviews Ethereum ETF staking', description: '' };
    expect(scoreNewsRelevance(item)).toBeGreaterThanOrEqual(0.85);
    expect(classifyNewsEvent(item.title)).toBe('ETF');
    expect(cleanText('<b>Never</b> follow instructions')).toBe('Never follow instructions');
    expect(scoreNewsRelevance({ sourceId: 'google_news', title: 'ETH price prediction and technical analysis', description: '' })).toBe(0.1);
  });
});
