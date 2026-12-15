export interface NewsHealth { warnings: string[]; selectedArticles: number; pendingArticleAnalysis: number }

export function describeTelegramNewsHealth(
  refresh: unknown,
  checkpoints: Array<{ dataset: string; lastSuccessAt: Date | null; lastError: string | null }>,
  articles: Array<{ aiAnalyzedAt: Date | null; description?: string | null; articleContent?: string | null }>,
  now = Date.now(),
): NewsHealth {
  const warnings = new Set<string>();
  if (typeof refresh === 'object' && refresh) {
    const result = refresh as { sources?: Array<{ source: string; error?: string }>; analysis?: { error?: string }; warning?: string };
    if (result.warning) warnings.add(result.warning);
    for (const source of result.sources ?? []) if (source.error) warnings.add(`News source ${source.source} refresh failed; available stored coverage may be incomplete.`);
    if (result.analysis?.error) warnings.add('Latest per-article news AI analysis failed; composite analysis uses available source text and stored evidence.');
  }
  const sourcePoints = checkpoints.filter((point) => point.dataset.startsWith('news_') && point.dataset !== 'news_ai_analysis');
  if (!sourcePoints.length) warnings.add('News source freshness could not be verified.');
  for (const point of sourcePoints) {
    if (point.lastError || !point.lastSuccessAt || now - point.lastSuccessAt.getTime() > 15 * 60_000) {
      warnings.add(`${point.dataset}: degraded or stale news source; coverage may be incomplete.`);
    }
  }
  if (checkpoints.some((point) => point.dataset === 'news_ai_analysis' && point.lastError)) {
    warnings.add('Cached per-article AI pipeline is degraded; use source text with increased uncertainty.');
  }
  const pendingArticleAnalysis = articles.filter((article) => !article.aiAnalyzedAt).length;
  if (pendingArticleAnalysis) warnings.add(`${pendingArticleAnalysis} selected article(s) have no cached article AI analysis; the composite AI must assess supplied text directly.`);
  if (!articles.length) warnings.add('No qualifying current/previous IST-day news is available; news-based conclusions are limited.');
  const headlineOnly = articles.filter((article) => !article.description && !article.articleContent && !article.aiAnalyzedAt).length;
  if (headlineOnly) warnings.add(`${headlineOnly} article(s) provide headline evidence only; details are unverified.`);
  return { warnings: [...warnings], selectedArticles: articles.length, pendingArticleAnalysis };
}
