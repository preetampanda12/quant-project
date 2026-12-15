import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Workspace scripts start in apps/api, while local secrets live at the
// repository root. Existing host/container variables remain authoritative.
loadEnv({
  path: [resolve(process.cwd(), '.env'), fileURLToPath(new URL('../../../.env', import.meta.url))],
  quiet: true,
});

const optionalUrl = z.string().url();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: optionalUrl.default('postgresql://postgres:postgres@localhost:5432/eth_intelligence?schema=public'),
  REDIS_URL: optionalUrl.default('redis://localhost:6379'),
  BINANCE_FUTURES_BASE_URL: optionalUrl.default('https://fapi.binance.com'),
  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_CHAT_ID: z.string().default(''),
  TELEGRAM_REPORT_TIME: z.string().regex(/^17:(3[5-9]|[45]\d)$/).default('17:50'),
  NEWS_USER_AGENT: z.string().min(10).default('ETHSessionIntelligence/1.0 local-research'),
  NEWS_POLL_MINUTES: z.coerce.number().int().min(2).max(60).default(5),
  TIMEZONE: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
  MARKET_SYMBOL: z.literal('ETHUSDT').default('ETHUSDT'),
  SESSION_START: z.literal('05:30').default('05:30'),
  SESSION_END: z.literal('17:30').default('17:30'),
  REPORT_DEADLINE: z.literal('17:45').default('17:45'),
  HISTORICAL_DAYS: z.coerce.number().int().min(1).max(30).default(20),
  MARKET_INTERVAL: z.literal('5m').default('5m'),
  ORDERBOOK_POLL_SECONDS: z.coerce.number().int().min(10).default(60),
  ORDERBOOK_DEPTH_LEVELS: z.coerce.number().int().min(5).max(100).default(20),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export const config = schema.parse(process.env);
export type AppConfig = z.infer<typeof schema>;
