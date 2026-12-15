import { XMLParser } from 'fast-xml-parser';
import { Prisma } from '../../generated/prisma/client.js';
import { config } from '../../config.js';
import { prisma } from '../../database/prisma.js';
import { analyzePendingNews } from './analyze.js';

export interface NormalizedNewsItem {
  url: string;
  sourceId: string;
  sourceName: string;
  sourceType: 'OFFICIAL' | 'MEDIA';
  title: string;
  description?: string;
  imageUrl?: string;
  language?: string;
  publishedAt: Date;
  rawMetadata?: Record<string, unknown>;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', trimValues: true });
const FETCH_TIMEOUT_MS = 15_000;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;

const RSS_SOURCES = [
  { id: 'ethereum_foundation', name: 'Ethereum Foundation', url: 'https://blog.ethereum.org/feed.xml', type: 'OFFICIAL' as const },
  { id: 'sec', name: 'U.S. SEC', url: 'https://www.sec.gov/news/pressreleases.rss', type: 'OFFICIAL' as const },
  { id: 'federal_reserve', name: 'Federal Reserve', url: 'https://www.federalreserve.gov/feeds/press_all.xml', type: 'OFFICIAL' as const },
  { id: 'google_news', name: 'Google News', url: 'https://news.google.com/rss/search?q=%28Ethereum%20OR%20ETH%20OR%20Ether%29%20when%3A1d&hl=en-US&gl=US&ceid=US%3Aen', type: 'MEDIA' as const },
];

const OFFICIAL_CONTENT_HOSTS = ['blog.ethereum.org', 'ethereum.org', 'sec.gov', 'www.sec.gov', 'federalreserve.gov', 'www.federalreserve.gov'];

function asArray<T>(value: T | T[] | undefined): T[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function stringValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return stringValue(record['#text'] ?? record['@_href'] ?? record.href ?? '');
  }
  return '';
}

export function cleanText(value: unknown, maxLength = 4_000): string {
  return stringValue(value)
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function canonicalizeNewsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|ref$|ref_|source$|campaign$|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString().slice(0, 2_048);
  } catch {
    return null;
  }
}

function parseDate(value: unknown): Date | null {
  const raw = stringValue(value);
  if (!raw) return null;
  const gdelt = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  const date = gdelt
    ? new Date(`${gdelt[1]}-${gdelt[2]}-${gdelt[3]}T${gdelt[4]}:${gdelt[5]}:${gdelt[6]}Z`)
    : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function extractLink(item: Record<string, unknown>): string {
  const links = asArray(item.link);
  const alternate = links.find((link) => link && typeof link === 'object' && (link as Record<string, unknown>)['@_rel'] === 'alternate');
  return stringValue(alternate ?? links[0] ?? item.guid);
}

export function parseRssFeed(xml: string, source: typeof RSS_SOURCES[number]): NormalizedNewsItem[] {
  const document = parser.parse(xml) as Record<string, any>;
  const entries = [
    ...asArray(document?.rss?.channel?.item),
    ...asArray(document?.feed?.entry),
    ...asArray(document?.['rdf:RDF']?.item),
  ];
  return entries.flatMap((entry: Record<string, unknown>) => {
    const url = canonicalizeNewsUrl(extractLink(entry));
    const title = cleanText(entry.title, 1_000);
    const publishedAt = parseDate(entry.pubDate ?? entry.published ?? entry.updated ?? entry['dc:date']);
    if (!url || !title || !publishedAt) return [];
    return [{
      url,
      sourceId: source.id,
      sourceName: source.id === 'google_news' ? cleanText(entry.source, 160) || source.name : source.name,
      sourceType: source.type,
      title,
      description: cleanText(entry.description ?? entry.summary ?? entry.content) || undefined,
      publishedAt,
      rawMetadata: { feed: source.url },
    }];
  });
}

export function scoreNewsRelevance(item: Pick<NormalizedNewsItem, 'sourceId' | 'title' | 'description'>): number {
  if (item.sourceId === 'ethereum_foundation') return 1;
  const text = `${item.title} ${item.description ?? ''}`.toLowerCase();
  if (/\b(prediction market|price prediction|price forecast|technical analysis|how to buy|will (ethereum|eth)|price today)\b/.test(text)) return 0.1;
  let score = 0;
  if (/\b(ethereum|ether|eth)\b/.test(text)) score += 0.7;
  if (/\b(crypto|cryptocurrency|digital asset|blockchain|stablecoin|defi)\b/.test(text)) score += 0.35;
  if (/\b(etf|exchange.traded fund|staking|upgrade|hard fork|exploit|hack|regulation|sec)\b/.test(text)) score += 0.15;
  if (item.sourceId === 'federal_reserve' && /\b(fomc|interest rate|monetary policy|inflation|federal funds|liquidity)\b/.test(text)) score += 0.45;
  return Math.min(1, score);
}

export function classifyNewsEvent(title: string, description = ''): string {
  const text = `${title} ${description}`.toLowerCase();
  if (/\b(hack|exploit|breach|stolen|vulnerability)\b/.test(text)) return 'SECURITY';
  if (/\b(etf|exchange.traded fund)\b/.test(text)) return 'ETF';
  if (/\b(sec|regulat|lawsuit|court|legislation|congress)\b/.test(text)) return 'REGULATION';
  if (/\b(fomc|interest rate|inflation|monetary policy|federal reserve)\b/.test(text)) return 'MACRO';
  if (/\b(upgrade|hard fork|testnet|mainnet|eip|protocol)\b/.test(text)) return 'PROTOCOL';
  if (/\b(exchange|binance|coinbase|kraken|listing|delisting)\b/.test(text)) return 'EXCHANGE';
  if (/\b(whale|wallet|transfer|on.chain|staking)\b/.test(text)) return 'ON_CHAIN';
  return 'GENERAL';
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'user-agent': config.NEWS_USER_AGENT, accept: 'application/rss+xml, application/xml, text/xml, application/json;q=0.9' },
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.text();
}

function isAllowedOfficialHost(hostname: string) {
  const normalized = hostname.toLowerCase();
  return OFFICIAL_CONTENT_HOSTS.some((host) => normalized === host || normalized.endsWith(`.${host}`));
}

async function fetchOfficialArticleContent(inputUrl: string): Promise<string | null> {
  let current = new URL(inputUrl);
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    if (!isAllowedOfficialHost(current.hostname)) return null;
    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'user-agent': config.NEWS_USER_AGENT, accept: 'text/html,application/xhtml+xml' },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) return null;
      current = new URL(location, current);
      continue;
    }
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().includes('text/html')) return null;
    const declaredLength = Number(response.headers.get('content-length') ?? 0);
    if (declaredLength > 2_000_000) return null;
    const html = (await response.text()).slice(0, 2_000_000)
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
    const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
      ?? html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]
      ?? '';
    const content = cleanText(article, 12_000);
    return content.length >= 200 ? content : null;
  }
  return null;
}

async function fetchGdelt(): Promise<NormalizedNewsItem[]> {
  const query = encodeURIComponent('(ethereum OR ether OR "ETH" OR cryptocurrency)');
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${query}&mode=artlist&maxrecords=75&format=json&sort=datedesc&timespan=24h`;
  const payload = JSON.parse(await fetchText(url)) as { articles?: Array<Record<string, unknown>> };
  return (payload.articles ?? []).flatMap((article) => {
    const canonicalUrl = canonicalizeNewsUrl(stringValue(article.url));
    const title = cleanText(article.title, 1_000);
    const publishedAt = parseDate(article.seendate);
    if (!canonicalUrl || !title || !publishedAt) return [];
    let domain = cleanText(article.domain, 160);
    if (!domain) try { domain = new URL(canonicalUrl).hostname; } catch { domain = 'GDELT source'; }
    return [{
      url: canonicalUrl,
      sourceId: `gdelt:${domain}`.slice(0, 80),
      sourceName: domain,
      sourceType: 'MEDIA' as const,
      title,
      description: cleanText(article.snippet ?? article.description) || undefined,
      imageUrl: canonicalizeNewsUrl(stringValue(article.socialimage)) ?? undefined,
      language: cleanText(article.language, 16) || undefined,
      publishedAt,
      rawMetadata: { provider: 'GDELT', sourceCountry: article.sourcecountry ?? null },
    }];
  });
}

async function updateCheckpoint(dataset: string, data: { success?: boolean; error?: string; count?: number }) {
  const now = new Date();
  await prisma.ingestionCheckpoint.upsert({
    where: { symbol_dataset: { symbol: 'NEWS', dataset } },
    create: {
      symbol: 'NEWS', dataset,
      lastSuccessAt: data.success ? now : null,
      lastErrorAt: data.error ? now : null,
      lastError: data.error ?? null,
      metadata: { count: data.count ?? 0 },
    },
    update: {
      ...(data.success ? { lastSuccessAt: now, lastError: null } : { lastErrorAt: now, lastError: data.error }),
      metadata: { count: data.count ?? 0 },
    },
  });
}

async function persistItems(items: NormalizedNewsItem[]): Promise<number> {
  const cutoff = Date.now() - MAX_AGE_MS;
  const unique = new Map(items.map((item) => [item.url, item]));
  let accepted = 0;
  for (const item of unique.values()) {
    if (item.publishedAt.getTime() < cutoff || item.publishedAt.getTime() > Date.now() + 5 * 60_000) continue;
    const relevanceScore = scoreNewsRelevance(item);
    if (relevanceScore < 0.3) continue;
    const credibilityScore = item.sourceType === 'OFFICIAL' ? 1 : 0.55;
    const existing = item.sourceType === 'OFFICIAL'
      ? await prisma.newsArticle.findUnique({ where: { canonicalUrl: item.url }, select: { articleContent: true, contentFetchedAt: true } })
      : null;
    let articleContent = existing?.articleContent ?? null;
    let contentFetchedAt = existing?.contentFetchedAt ?? null;
    if (item.sourceType === 'OFFICIAL' && !articleContent) {
      try {
        articleContent = await fetchOfficialArticleContent(item.url);
        if (articleContent) contentFetchedAt = new Date();
      } catch {
        // RSS metadata remains usable when an official page is temporarily unavailable.
      }
    }
    const data = {
      sourceId: item.sourceId,
      sourceName: item.sourceName,
      sourceType: item.sourceType,
      title: item.title,
      description: item.description ?? null,
      articleContent,
      contentFetchedAt,
      imageUrl: item.imageUrl ?? null,
      language: item.language ?? null,
      publishedAt: item.publishedAt,
      fetchedAt: new Date(),
      relevanceScore,
      credibilityScore,
      eventType: classifyNewsEvent(item.title, item.description),
      rawMetadata: (item.rawMetadata ?? {}) as Prisma.InputJsonValue,
      ...(!existing?.articleContent && articleContent ? { analysisVersion: 0, aiAnalyzedAt: null } : {}),
    };
    await prisma.newsArticle.upsert({ where: { canonicalUrl: item.url }, create: { canonicalUrl: item.url, ...data }, update: data });
    accepted += 1;
  }
  return accepted;
}

async function runNewsIngestion() {
  const tasks = [
    { id: 'gdelt', load: fetchGdelt },
    ...RSS_SOURCES.map((source) => ({ id: source.id, load: async () => parseRssFeed(await fetchText(source.url), source) })),
  ];
  const results = await Promise.allSettled(tasks.map(async (source) => {
    const items = await source.load();
    const count = await persistItems(items);
    await updateCheckpoint(`news_${source.id}`, { success: true, count });
    return { source: source.id, fetched: items.length, accepted: count };
  }));

  const sources = [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index]!;
    if (result.status === 'fulfilled') sources.push(result.value);
    else {
      const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
      await updateCheckpoint(`news_${tasks[index]!.id}`, { error: message });
      sources.push({ source: tasks[index]!.id, fetched: 0, accepted: 0, error: message });
    }
  }

  let analysis: unknown = { analyzed: 0, skipped: 'GROQ_API_KEY is not configured' };
  if (config.GROQ_API_KEY) {
    try {
      analysis = await analyzePendingNews();
      await updateCheckpoint('news_ai_analysis', { success: true, count: (analysis as { analyzed: number }).analyzed });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await updateCheckpoint('news_ai_analysis', { error: message });
      analysis = { analyzed: 0, error: message };
    }
  }
  return { sources, analysis };
}

let activeIngestion: Promise<Awaited<ReturnType<typeof runNewsIngestion>>> | null = null;

export function ingestNews() {
  if (activeIngestion) return activeIngestion;
  activeIngestion = runNewsIngestion().finally(() => { activeIngestion = null; });
  return activeIngestion;
}
