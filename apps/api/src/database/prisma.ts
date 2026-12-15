import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../config.js';
import { PrismaClient } from '../generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: config.DATABASE_URL });
export const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function databaseHealth() {
  const started = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  return { status: 'ok' as const, latencyMs: Date.now() - started };
}
