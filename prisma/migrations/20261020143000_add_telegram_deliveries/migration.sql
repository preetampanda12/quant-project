CREATE TABLE "telegram_deliveries" (
    "id" TEXT NOT NULL,
    "symbol" VARCHAR(20) NOT NULL,
    "session_date" DATE NOT NULL,
    "chat_id_hash" VARCHAR(64) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "bias" VARCHAR(16),
    "confidence" INTEGER,
    "report_text" TEXT,
    "message_ids" JSONB NOT NULL DEFAULT '[]',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMPTZ(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "telegram_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "telegram_deliveries_symbol_session_date_chat_id_hash_key"
ON "telegram_deliveries"("symbol", "session_date", "chat_id_hash");

CREATE INDEX "telegram_deliveries_session_date_status_idx"
ON "telegram_deliveries"("session_date" DESC, "status");
