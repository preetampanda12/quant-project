# ETH Session Intelligence

ETH Session Intelligence is a production-oriented ETHUSDT USDⓈ-M perpetual research platform. It collects public Binance market data during the **Asia Session Analysis Window** (05:30–17:30 IST / 00:00–12:00 UTC), persists source observations in PostgreSQL, calculates deterministic metrics, and publishes Groq-assisted research reports after reconciliation.

It is a market-research system only. There is no account connectivity, order placement, leverage control, signal execution, or trading API.

## What is implemented

- React 19 + TypeScript + Vite responsive terminal UI with Tailwind, shadcn-style primitives, Lucide, Recharts, TanStack Query, Zustand, and React Router.
- Fastify REST API with Zod input/response-contract validation, rate limits, strict CORS, and server-sent events.
- PostgreSQL + Prisma normalized time-series storage and a generated SQL migration.
- BullMQ + Redis durable collectors, UTC job schedulers, retries, restart recovery, and database job logs.
- Official public Binance USDⓈ-M Futures endpoints for candles, OI, taker volume, confirmed funding, current premium information, and depth.
- Free news intelligence ingestion from GDELT plus official Ethereum Foundation, SEC, and Federal Reserve feeds; no additional news API key is required.
- Cached Groq news classification with evidence links, source health, deterministic relevance filtering, and 5m/30m post-publication price-reaction context from persisted candles.
- Automatic first-run backfill of up to 20 latest completed observation windows.
- Deterministic OI, Aggregated Taker CVD, funding-event, OBI, range, percentile, coverage, and nearest-neighbor calculations.
- Genuine live order-book snapshots only. Historical OBI remains `NULL` and is clearly marked unavailable.
- Groq backend integration with allowlisted read-only database tools, validated report JSON, persisted conversations, and no arbitrary SQL.
- Unit, API contract, optional PostgreSQL integration, and Playwright UI tests.
- Docker Compose for PostgreSQL, Redis, migration, API, worker, and web services.

## Architecture

```text
Binance public Futures API
        │ validated responses, retry/backoff, timestamp boundaries
        ▼
BullMQ worker ───────────── Redis
        │ raw immutable observations + checkpoints
        ▼
PostgreSQL / Prisma
        │ deterministic TypeScript metrics
        ├── Fastify REST + SSE ── React dashboard
        └── allowlisted read tools ── Groq reports/chat

GDELT + official RSS feeds ── BullMQ news collector ── PostgreSQL
                                      └── Groq classification + evidence-linked UI
```

Every quantitative value shown to a production user comes from Binance data persisted in PostgreSQL. Fixtures exist only under test directories and are never loaded by runtime code.

## Quick start with Docker

Requirements: Docker Engine with Compose and outbound HTTPS access to Binance and Groq.

1. Copy the environment template:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Edit `.env`:

   - Put the real Groq credential in `GROQ_API_KEY`. It is read only by the API/worker and is never bundled by Vite. Compose automatically overrides the local database/Redis hosts with the internal `postgres` and `redis` service names; `DOCKER_DATABASE_URL` and `DOCKER_REDIS_URL` can override those defaults.
   - Set `CORS_ORIGIN` and `PUBLIC_API_BASE_URL` to the deployed web/API origins when not running locally.

3. Launch the stack:

   ```powershell
   docker compose up --build
   ```

4. Open `http://localhost:5173`. API health is at `http://localhost:4000/api/health`.

The `migrate` service applies `prisma/migrations` before the API and worker start. On the first worker startup, an idempotent backfill job requests the latest 20 completed observation sessions. Binance historical availability and regional access restrictions determine actual coverage; gaps are recorded, never estimated.

## Local development

Requirements: Node.js 20.19+, PostgreSQL 16+, and Redis 7+.

```powershell
Copy-Item .env.example .env
npm install
npm run db:migrate
npm run dev
```

`npm run dev` runs the API at port 4000, the BullMQ worker, and Vite at port 5173. Closing the browser does not stop the worker.

The news collector runs every `NEWS_POLL_MINUTES` (default: 5). `NEWS_USER_AGENT` is sent to official feeds. GDELT and RSS ingestion require no API key; `GROQ_API_KEY` is used only for cached impact classification.

Useful commands:

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run db:studio
```

To run the PostgreSQL integration test, point `TEST_DATABASE_URL` at a disposable migrated database. It is skipped when that variable is absent.

## Observation and report schedule

All database timestamps are UTC. India has no daylight-saving transition.

| Event | IST | UTC | Worker behavior |
|---|---:|---:|---|
| Window opens | 05:30 | 00:00 | Live interval and 60-second depth collection begins |
| Window closes | 17:30 | 12:00 | Final exchange intervals are reconciled |
| Finalize job | 17:31 | 12:01 | Summary, coverage, ranks, and similarity are recomputed |
| Report job | 17:35 | 12:05 | Groq report generation begins with retries |
| Deadline | 17:45 | 12:15 | Report is published or explicitly marked delayed/failed |

The collector scheduler runs every configured interval but exits without writes outside the window. BullMQ job schedulers use `tz: UTC`, uniqueness constraints prevent duplicated observations and summaries, and startup reconciliation recovers the latest completed session after downtime.

## Metric definitions and limits

- **Open interest:** opening/closing/max/min OI, base and quote-value changes, percentage change, and a sign-based price/OI classification. Both operands use matching units.
- **Aggregated Taker CVD:** cumulative sum of Binance five-minute taker buy minus sell volume, reset to zero at the start of every observation window. It is not tick-level reconstructed CVD.
- **Funding:** confirmed funding events only, retaining real event timestamps. Current premium-index funding is separately labeled indicative.
- **Order-book imbalance:** `(bid notional - ask notional) / (bid notional + ask notional)` across the configured top levels. It uses only live snapshots collected by this system. Visible liquidity is transient and does not guarantee execution.
- **Similarity:** standardized Euclidean distance over at least three comparable stored features. It is transparent descriptive research, not a trained prediction model.

Completeness, validity, and statistical confidence are separate fields. Completeness never implies forecast accuracy.

## API surface

```text
GET  /api/health                 GET  /api/system/status
GET  /api/market/current         GET  /api/market/candles
GET  /api/session/current        GET  /api/session/:date
GET  /api/sessions/recent        GET  /api/analytics/oi
GET  /api/analytics/cvd          GET  /api/analytics/funding
GET  /api/analytics/orderbook    GET  /api/analytics/compare
GET  /api/reports                GET  /api/reports/latest
GET  /api/reports/:date          POST /api/ai/chat
GET  /api/ai/conversations       GET  /api/data/coverage
GET  /api/news                   POST /api/news/refresh
GET  /api/stream
```

Backfill and scheduler operations are deliberately not public routes.

## Groq security model

The backend presents only named read operations such as current/recent sessions, metric-specific observations, comparisons, and historical statistics. Tool arguments pass Zod validation and dispatch through a closed switch. There is no SQL tool. The loop is capped, user/database prompt injection is treated as untrusted text, Markdown is sanitized in the browser, and authoritative mathematics never runs in the model.

If `GROQ_API_KEY` is missing or Groq is unavailable, collection and deterministic analytics continue. Chat returns a service-unavailable error and the scheduled report is marked delayed/failed rather than replaced with static AI text.

## Binance reliability and regional access

The adapter applies timeouts, exponential backoff with jitter, `Retry-After` awareness, schema validation, bounded response sizes, strict window filtering, and idempotent inserts. HTTP 418 is never bypassed; HTTP 429 and transient server failures are retried within limits. If Binance is unavailable or restricted in the deployment region, checkpoints and report warnings show the failure.

## Production deployment notes

- Run PostgreSQL and Redis on durable volumes with backups and access controls.
- Run exactly the intended number of worker replicas. Database uniqueness and BullMQ locks provide idempotency, but capacity must support the 60-second collector cadence.
- Terminate TLS at a reverse proxy and set an exact `CORS_ORIGIN`.
- Store `GROQ_API_KEY` in the platform secret manager, not in Git or a `VITE_` variable.
- Monitor `/api/health`, `background_jobs`, `ingestion_checkpoints`, failed BullMQ jobs, and report deadlines.
- Preserve the raw-data archive unless a separately reviewed retention policy is introduced.
- The API container is stateless; PostgreSQL and Redis hold durable state.

## Source layout

```text
apps/web/          React dashboard and Playwright specs
apps/api/          Fastify API, Binance adapters, worker, scheduler, Groq
packages/shared/   Deterministic session and metric functions
prisma/            Schema and SQL migrations
docker-compose.yml Complete local production-like stack
```

## Telegram daily AI briefing

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the backend `.env`, then restart the API and worker. Create the bot through Telegram's @BotFather and send `/start` to your bot before enabling private-chat delivery. Never put the bot token in a frontend variable.

The worker queues a detailed composite Groq report at **17:50 Asia/Kolkata** each day, after the 17:30 session close. `TELEGRAM_REPORT_TIME` may be adjusted between 17:35 and 17:59. The report includes stored market parameters, current and previous IST calendar-day news, linked sources, AI directional bias/confidence, conditional scenarios, and data gaps. Source selection uses the 12 highest-impact/relevance stored qualifying articles, with up to six source links in the delivered text.

Keep the server, database, Redis, worker, and internet running for on-time delivery. Jobs retain their original scheduled IST date across downtime and retries. Restarting between the configured time and 18:00 queues a catch-up. Overdue jobs are recorded as `EXPIRED`; messages are never started when less than 16 seconds remain before 18:00 IST. This guard reserves the 15-second request timeout, although remote processing and network delivery cannot be guaranteed to finish at an exact time.

Data Health shows configuration, last delivery status, and failure reasons. Detailed reports are split into Telegram-sized parts with at least 1.1 seconds between sends. Rate limits honor Telegram's `retry_after` while respecting the deadline. News refresh has a bounded wait; source outages, stale coverage, and pending article analyses are visible in the report, and source text is supplied for composite analysis. Groq receives the full JSON schema and gets one bounded repair attempt for malformed output.

`telegram_deliveries` records saved report text and acknowledged message IDs so retries resume from the last saved part. A renewable per-date lock coordinates workers and recovery. An interrupted/ambiguous send is marked `REVIEW_REQUIRED` for chat verification, avoiding blind resends. No send-now/recovery endpoint is publicly exposed.

After building, inspect uncertain deliveries locally with `npm run telegram:recover -- --list`. Verify the numbered report parts in your Telegram chat, then run one of:

```powershell
# The next unrecorded part arrived: record its actual Telegram message ID.
npm run telegram:recover -- --id DELIVERY_ID --ack-message-id MESSAGE_ID
# You verified that the next unrecorded part did not arrive.
npm run telegram:recover -- --id DELIVERY_ID --confirm-not-received
# Requeue a READY/FAILED delivery, e.g. after resolving configuration or queue failure.
npm run telegram:recover -- --id DELIVERY_ID --resume
```

The command verifies that the configured chat matches the saved delivery, retains reconciliation notes, and queues only remaining parts within the deadline. Fully acknowledged reports become `SENT`. Unsent parts after cutoff become `EXPIRED`. Never confirm a part missing without inspecting the chat; Telegram does not provide a general sent-message-history lookup for automatic reconciliation.

## Disclaimer

This application is for historical analysis and market research. It does not provide investment advice, a prediction guarantee, or trade execution.
