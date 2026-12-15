import { buildApp } from './app.js';
import { config } from './config.js';
import { prisma } from './database/prisma.js';
import { intelligenceQueue, redis } from './scheduler/queue.js';

const app = await buildApp();
await app.listen({ port: config.API_PORT, host: config.API_HOST });

async function shutdown(signal: string) {
  app.log.info({ signal }, 'shutting down API');
  await app.close();
  await intelligenceQueue.close();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
