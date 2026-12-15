-- CreateTable
CREATE TABLE "news_articles" (
    "id" TEXT NOT NULL,
    "canonical_url" VARCHAR(2048) NOT NULL,
    "source_id" VARCHAR(80) NOT NULL,
    "source_name" VARCHAR(160) NOT NULL,
    "source_type" VARCHAR(32) NOT NULL,
    "title" VARCHAR(1000) NOT NULL,
    "description" TEXT,
    "image_url" VARCHAR(2048),
    "language" VARCHAR(16),
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "relevance_score" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "credibility_score" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "event_type" VARCHAR(64),
    "sentiment" VARCHAR(24),
    "impact_horizon" VARCHAR(32),
    "impact_score" INTEGER,
    "confidence" INTEGER,
    "ai_summary" TEXT,
    "ai_rationale" TEXT,
    "ai_analyzed_at" TIMESTAMPTZ(3),
    "raw_metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "news_articles_canonical_url_key" ON "news_articles"("canonical_url");
CREATE INDEX "news_articles_published_at_idx" ON "news_articles"("published_at" DESC);
CREATE INDEX "news_articles_relevance_score_published_at_idx" ON "news_articles"("relevance_score" DESC, "published_at" DESC);
CREATE INDEX "news_articles_impact_score_published_at_idx" ON "news_articles"("impact_score" DESC, "published_at" DESC);
