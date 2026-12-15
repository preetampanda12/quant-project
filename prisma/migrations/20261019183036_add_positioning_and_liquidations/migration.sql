-- AlterTable
ALTER TABLE "daily_session_summaries" ADD COLUMN     "global_long_end" DECIMAL(10,6),
ADD COLUMN     "global_long_short_ratio" DECIMAL(18,8),
ADD COLUMN     "global_short_end" DECIMAL(10,6),
ADD COLUMN     "liquidation_event_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "net_liquidation_usd" DECIMAL(38,18),
ADD COLUMN     "smart_money_divergence" DECIMAL(18,8),
ADD COLUMN     "top_trader_long_end" DECIMAL(10,6),
ADD COLUMN     "top_trader_long_short_ratio" DECIMAL(18,8),
ADD COLUMN     "top_trader_short_end" DECIMAL(10,6),
ADD COLUMN     "total_long_liquidation_usd" DECIMAL(38,18),
ADD COLUMN     "total_short_liquidation_usd" DECIMAL(38,18);

-- CreateTable
CREATE TABLE "top_trader_ratio_5m" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "interval" VARCHAR(10) NOT NULL DEFAULT '5m',
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "top_long_ratio" DECIMAL(10,6) NOT NULL,
    "top_short_ratio" DECIMAL(10,6) NOT NULL,
    "top_long_short_ratio" DECIMAL(18,8) NOT NULL,
    "global_long_ratio" DECIMAL(10,6),
    "global_short_ratio" DECIMAL(10,6),
    "global_long_short_ratio" DECIMAL(18,8),
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE',
    "source_endpoint" VARCHAR(120) NOT NULL,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "top_trader_ratio_5m_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "forced_liquidations" (
    "id" BIGSERIAL NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "side" VARCHAR(10) NOT NULL,
    "liquidated_side" VARCHAR(10) NOT NULL,
    "price" DECIMAL(28,12) NOT NULL,
    "quantity" DECIMAL(38,18) NOT NULL,
    "notional_usd" DECIMAL(38,18) NOT NULL,
    "source" VARCHAR(40) NOT NULL DEFAULT 'BINANCE_WS',
    "source_endpoint" VARCHAR(120) NOT NULL DEFAULT 'wss://fstream.binance.com/ws/ethusdt@forceOrder',
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'VALID',
    "ingestion_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forced_liquidations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "top_trader_ratio_5m_symbol_timestamp_idx" ON "top_trader_ratio_5m"("symbol", "timestamp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "top_trader_ratio_5m_symbol_interval_timestamp_key" ON "top_trader_ratio_5m"("symbol", "interval", "timestamp");

-- CreateIndex
CREATE INDEX "forced_liquidations_symbol_timestamp_idx" ON "forced_liquidations"("symbol", "timestamp" DESC);
