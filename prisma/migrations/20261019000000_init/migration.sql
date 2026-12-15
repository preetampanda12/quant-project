-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('COMPLETE', 'PARTIAL', 'UNAVAILABLE', 'PROCESSING', 'FAILED');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'GENERATING', 'PUBLISHED', 'DELAYED', 'FAILED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'DELAYED');

-- CreateEnum
CREATE TYPE "ValidationStatus" AS ENUM ('VALID', 'INVALID', 'PARTIAL');

-- CreateTable
CREATE TABLE "market_candles_5m" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "interval" VARCHAR(10) NOT NULL DEFAULT '5m',
    "open_time" TIMESTAMPTZ(3) NOT NULL,
    "close_time" TIMESTAMPTZ(3) NOT NULL,
    "open" DECIMAL(28,12) NOT NULL,
    "high" DECIMAL(28,12) NOT NULL,
    "low" DECIMAL(28,12) NOT NULL,
    "close" DECIMAL(28,12) NOT NULL,
    "volume" DECIMAL(38,18) NOT NULL,
    "quote_volume" DECIMAL(38,18) NOT NULL,
    "trade_count" INTEGER NOT NULL,
    "taker_buy_base_volume" DECIMAL(38,18) NOT NULL,
    "taker_buy_quote_volume" DECIMAL(38,18) NOT NULL,
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_candles_5m_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "open_interest_5m" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "interval" VARCHAR(10) NOT NULL DEFAULT '5m',
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "base_asset_oi" DECIMAL(38,18) NOT NULL,
    "quote_value_oi" DECIMAL(38,18) NOT NULL,
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "open_interest_5m_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taker_volume_5m" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "interval" VARCHAR(10) NOT NULL DEFAULT '5m',
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "buy_volume" DECIMAL(38,18) NOT NULL,
    "sell_volume" DECIMAL(38,18) NOT NULL,
    "buy_sell_ratio" DECIMAL(28,12),
    "delta" DECIMAL(38,18) NOT NULL,
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "taker_volume_5m_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "funding_events" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "funding_time" TIMESTAMPTZ(3) NOT NULL,
    "funding_rate" DECIMAL(28,18) NOT NULL,
    "mark_price" DECIMAL(28,12),
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "funding_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_book_snapshots" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "last_update_id" BIGINT,
    "bid_notional" DECIMAL(38,18) NOT NULL,
    "ask_notional" DECIMAL(38,18) NOT NULL,
    "imbalance" DECIMAL(28,18),
    "depth_levels" INTEGER NOT NULL,
    "best_bid" DECIMAL(28,12),
    "best_ask" DECIMAL(28,12),
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_book_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_session_summaries" (
    "id" TEXT NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "session_date" DATE NOT NULL,
    "window_name" VARCHAR(64) NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "window_end" TIMESTAMPTZ(3) NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'PROCESSING',
    "source_type" VARCHAR(32) NOT NULL,
    "price_open" DECIMAL(28,12),
    "price_high" DECIMAL(28,12),
    "price_low" DECIMAL(28,12),
    "price_close" DECIMAL(28,12),
    "price_change_percent" DECIMAL(18,8),
    "price_range_percent" DECIMAL(18,8),
    "close_location" DECIMAL(18,8),
    "oi_start" DECIMAL(38,18),
    "oi_end" DECIMAL(38,18),
    "oi_max" DECIMAL(38,18),
    "oi_min" DECIMAL(38,18),
    "oi_change" DECIMAL(38,18),
    "oi_change_quote" DECIMAL(38,18),
    "oi_change_percent" DECIMAL(18,8),
    "oi_price_classification" VARCHAR(64),
    "total_taker_buy" DECIMAL(38,18),
    "total_taker_sell" DECIMAL(38,18),
    "cumulative_delta" DECIMAL(38,18),
    "normalized_delta" DECIMAL(18,12),
    "price_cvd_divergence" DECIMAL(18,8),
    "latest_funding_rate" DECIMAL(28,18),
    "average_funding_rate" DECIMAL(28,18),
    "funding_event_count" INTEGER NOT NULL DEFAULT 0,
    "obi_average" DECIMAL(28,18),
    "obi_median" DECIMAL(28,18),
    "obi_max" DECIMAL(28,18),
    "obi_min" DECIMAL(28,18),
    "obi_latest" DECIMAL(28,18),
    "obi_sample_count" INTEGER NOT NULL DEFAULT 0,
    "candle_coverage" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "oi_coverage" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "taker_coverage" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "obi_coverage" DECIMAL(8,4),
    "completeness" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "validity" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "statistical_confidence" VARCHAR(32) NOT NULL DEFAULT 'LIMITED',
    "missing_data" JSONB NOT NULL DEFAULT '[]',
    "historical_ranks" JSONB,
    "similar_sessions" JSONB,
    "finalized_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_session_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_ai_reports" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "deadline" TIMESTAMPTZ(3) NOT NULL,
    "groq_model" VARCHAR(120) NOT NULL,
    "summary" TEXT,
    "structured_analysis" JSONB,
    "historical_observations" JSONB,
    "missing_data_warnings" JSONB NOT NULL DEFAULT '[]',
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_ai_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_checkpoints" (
    "id" TEXT NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "dataset" VARCHAR(50) NOT NULL,
    "last_exchange_time" TIMESTAMPTZ(3),
    "last_success_at" TIMESTAMPTZ(3),
    "last_error_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "metadata" JSONB,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ingestion_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "background_jobs" (
    "id" TEXT NOT NULL,
    "queue_job_id" VARCHAR(160),
    "name" VARCHAR(80) NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "scheduled_for" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "duration_ms" INTEGER,
    "error" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "background_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_conversations" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(160) NOT NULL DEFAULT 'Research conversation',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_messages" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "role" VARCHAR(16) NOT NULL,
    "content" TEXT NOT NULL,
    "source_sessions" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backfill_runs" (
    "id" TEXT NOT NULL,
    "requested_days" INTEGER NOT NULL,
    "completed_days" INTEGER NOT NULL DEFAULT 0,
    "status" "SessionStatus" NOT NULL DEFAULT 'PROCESSING',
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),
    "errors" JSONB NOT NULL DEFAULT '[]',
    "coverage" JSONB,

    CONSTRAINT "backfill_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "future_outcomes" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "outcome_window_start" TIMESTAMPTZ(3) NOT NULL,
    "outcome_window_end" TIMESTAMPTZ(3) NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "price_change_percent" DECIMAL(18,8),
    "metadata" JSONB,

    CONSTRAINT "future_outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_candles_5m_symbol_open_time_idx" ON "market_candles_5m"("symbol", "open_time" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "market_candles_5m_symbol_interval_open_time_key" ON "market_candles_5m"("symbol", "interval", "open_time");

-- CreateIndex
CREATE INDEX "open_interest_5m_symbol_timestamp_idx" ON "open_interest_5m"("symbol", "timestamp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "open_interest_5m_symbol_interval_timestamp_key" ON "open_interest_5m"("symbol", "interval", "timestamp");

-- CreateIndex
CREATE INDEX "taker_volume_5m_symbol_timestamp_idx" ON "taker_volume_5m"("symbol", "timestamp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "taker_volume_5m_symbol_interval_timestamp_key" ON "taker_volume_5m"("symbol", "interval", "timestamp");

-- CreateIndex
CREATE INDEX "funding_events_symbol_funding_time_idx" ON "funding_events"("symbol", "funding_time" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "funding_events_symbol_funding_time_key" ON "funding_events"("symbol", "funding_time");

-- CreateIndex
CREATE INDEX "order_book_snapshots_symbol_timestamp_idx" ON "order_book_snapshots"("symbol", "timestamp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "order_book_snapshots_symbol_timestamp_key" ON "order_book_snapshots"("symbol", "timestamp");

-- CreateIndex
CREATE INDEX "daily_session_summaries_symbol_session_date_idx" ON "daily_session_summaries"("symbol", "session_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "daily_session_summaries_symbol_session_date_window_name_key" ON "daily_session_summaries"("symbol", "session_date", "window_name");

-- CreateIndex
CREATE INDEX "daily_ai_reports_published_at_idx" ON "daily_ai_reports"("published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "daily_ai_reports_session_id_key" ON "daily_ai_reports"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "ingestion_checkpoints_symbol_dataset_key" ON "ingestion_checkpoints"("symbol", "dataset");

-- CreateIndex
CREATE UNIQUE INDEX "background_jobs_queue_job_id_key" ON "background_jobs"("queue_job_id");

-- CreateIndex
CREATE INDEX "background_jobs_name_created_at_idx" ON "background_jobs"("name", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_conversations_updated_at_idx" ON "ai_conversations"("updated_at" DESC);

-- CreateIndex
CREATE INDEX "ai_messages_conversation_id_created_at_idx" ON "ai_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "backfill_runs_started_at_idx" ON "backfill_runs"("started_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "future_outcomes_session_id_key" ON "future_outcomes"("session_id");

-- AddForeignKey
ALTER TABLE "daily_ai_reports" ADD CONSTRAINT "daily_ai_reports_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "daily_session_summaries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "future_outcomes" ADD CONSTRAINT "future_outcomes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "daily_session_summaries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
