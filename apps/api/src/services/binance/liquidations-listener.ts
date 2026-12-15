import { Prisma } from '../../generated/prisma/client.js';
import { isObservationWindowActive } from '@esi/shared';
import { config } from '../../config.js';
import { prisma } from '../../database/prisma.js';
import { publishEvent } from '../events.js';

const LIQUIDATION_STREAM_URL = 'wss://fstream.binance.com/market/ws/!forceOrder@arr';
const HEALTH_DATASET = 'liquidation_stream';

interface ForceOrderMessage {
  e: string;
  E: number;
  st?: number;
  o: {
    s: string;
    S: 'BUY' | 'SELL';
    p: string;
    q: string;
    ap?: string;
    z?: string;
    T: number;
    X?: string;
  };
}

let activeSocket: WebSocket | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let healthTimer: NodeJS.Timeout | null = null;
let isStopping = false;
let retryAttempt = 0;
let connectedAt: Date | null = null;
let lastMessageAt: Date | null = null;
let lastEthEventAt: Date | null = null;

function streamMetadata(status: 'CONNECTED' | 'DISCONNECTED') {
  return {
    status,
    endpoint: LIQUIDATION_STREAM_URL,
    connectedAt: connectedAt?.toISOString() ?? null,
    lastMessageAt: lastMessageAt?.toISOString() ?? null,
    lastEthEventAt: lastEthEventAt?.toISOString() ?? null,
  } satisfies Prisma.InputJsonObject;
}

async function recordHealth(connected: boolean, error?: string, exchangeTime?: Date) {
  const now = new Date();
  const metadata = streamMetadata(connected ? 'CONNECTED' : 'DISCONNECTED');
  await prisma.ingestionCheckpoint.upsert({
    where: { symbol_dataset: { symbol: config.MARKET_SYMBOL, dataset: HEALTH_DATASET } },
    create: {
      symbol: config.MARKET_SYMBOL,
      dataset: HEALTH_DATASET,
      lastExchangeTime: exchangeTime,
      lastSuccessAt: connected ? now : null,
      lastErrorAt: connected ? null : now,
      lastError: connected ? null : error ?? 'Liquidation stream disconnected',
      metadata,
    },
    update: connected
      ? { ...(exchangeTime ? { lastExchangeTime: exchangeTime } : {}), lastSuccessAt: now, lastErrorAt: null, lastError: null, metadata }
      : { lastErrorAt: now, lastError: error ?? 'Liquidation stream disconnected', metadata },
  });
}

async function messageText(data: unknown) {
  if (typeof data === 'string') return data;
  if (data instanceof Blob) return data.text();
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  if (ArrayBuffer.isView(data)) return new TextDecoder().decode(data);
  return String(data);
}

export function startLiquidationListener() {
  if (activeSocket) return;
  isStopping = false;

  console.info({ url: LIQUIDATION_STREAM_URL }, 'Connecting to Binance live liquidations WebSocket');

  try {
    const ws = new WebSocket(LIQUIDATION_STREAM_URL);
    activeSocket = ws;

    ws.onopen = () => {
      console.info('Binance live liquidations WebSocket connected');
      retryAttempt = 0;
      connectedAt = new Date();
      void recordHealth(true).catch((error) => console.error({ error }, 'Failed to persist liquidation stream health'));
      if (healthTimer) clearInterval(healthTimer);
      healthTimer = setInterval(() => {
        void recordHealth(true).catch((error) => console.error({ error }, 'Failed to persist liquidation stream heartbeat'));
      }, 30_000);
    };

    ws.onmessage = async (event) => {
      try {
        const data = await messageText(event.data);
        const payload = JSON.parse(data) as ForceOrderMessage;
        if (payload.e !== 'forceOrder' || !payload.o) return;
        lastMessageAt = new Date(payload.E || Date.now());

        const order = payload.o;
        if (order.s !== config.MARKET_SYMBOL || (payload.st !== undefined && payload.st !== 1)) return;

        const timestamp = new Date(order.T || payload.E || Date.now());
        if (!isObservationWindowActive(timestamp)) return;
        const side = order.S;
        const liquidatedSide = side === 'SELL' ? 'LONG' : 'SHORT';
        const price = new Prisma.Decimal(order.ap || order.p);
        const quantity = new Prisma.Decimal(order.z || order.q);
        const notionalUsd = price.mul(quantity);

        await prisma.forcedLiquidation.create({
          data: {
            symbol: config.MARKET_SYMBOL,
            timestamp,
            side,
            liquidatedSide,
            price,
            quantity,
            notionalUsd,
            sourceEndpoint: LIQUIDATION_STREAM_URL,
          },
        });
        lastEthEventAt = timestamp;
        await recordHealth(true, undefined, timestamp);

        publishEvent({
          type: 'market-update',
          data: {
            type: 'liquidation',
            liquidatedSide,
            notionalUsd: notionalUsd.toNumber(),
            price: price.toNumber(),
            timestamp: timestamp.toISOString(),
          },
        });
      } catch (err) {
        console.error({ error: err instanceof Error ? err.message : String(err) }, 'Error processing liquidation message');
      }
    };

    ws.onerror = (err) => {
      console.error({ error: err }, 'Binance liquidations WebSocket error');
    };

    ws.onclose = (event) => {
      activeSocket = null;
      if (healthTimer) clearInterval(healthTimer);
      healthTimer = null;
      void recordHealth(false, `WebSocket closed (${event.code}${event.reason ? `: ${event.reason}` : ''})`)
        .catch((error) => console.error({ error }, 'Failed to persist liquidation stream disconnect'));
      if (!isStopping) {
        const delay = Math.min(30_000, 1_000 * 2 ** retryAttempt + Math.floor(Math.random() * 500));
        retryAttempt += 1;
        console.warn({ delay, retryAttempt }, 'Liquidations WebSocket closed. Reconnecting...');
        reconnectTimer = setTimeout(startLiquidationListener, delay);
      }
    };
  } catch (err) {
    console.error({ error: err }, 'Failed to initialize liquidations WebSocket');
    if (!isStopping) {
      reconnectTimer = setTimeout(startLiquidationListener, 5_000);
    }
  }
}

export function stopLiquidationListener() {
  isStopping = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (healthTimer) clearInterval(healthTimer);
  healthTimer = null;
  if (activeSocket) {
    activeSocket.close();
    activeSocket = null;
  }
}
