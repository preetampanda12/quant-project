ALTER TABLE "news_articles"
ADD COLUMN "article_content" TEXT,
ADD COLUMN "content_fetched_at" TIMESTAMPTZ(3),
ADD COLUMN "analysis_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "market_confirmation" VARCHAR(24),
ADD COLUMN "market_evidence" JSONB;
