import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const enabled = Boolean(process.env.TEST_DATABASE_URL);
const describeDatabase = enabled ? describe : describe.skip;

describeDatabase('PostgreSQL persistence integration', () => {
  let db: PrismaClient;
  beforeAll(() => { db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL! }) }); });
  afterAll(async () => { await db.$disconnect(); });

  it('prevents duplicate interval records', async () => {
    const timestamp = new Date('2026-01-01T00:00:00Z');
    const row = { symbol: 'ETHUSDT', interval: '5m', timestamp, baseAssetOi: '1', quoteValueOi: '2', sourceEndpoint: '/fixture' };
    await db.openInterest5m.createMany({ data: [row, row], skipDuplicates: true });
    expect(await db.openInterest5m.count({ where: { symbol: 'ETHUSDT', timestamp } })).toBe(1);
    await db.openInterest5m.deleteMany({ where: { symbol: 'ETHUSDT', timestamp } });
  });
});
