import { describe, expect, it } from 'vitest';
import { Prisma } from '../src/generated/prisma/client.js';
import { jsonSafe } from '../src/utils/json.js';

describe('jsonSafe', () => {
  it('serializes Prisma decimals as JSON numbers before Decimal.toJSON can turn them into strings', () => {
    const result = jsonSafe({
      value: new Prisma.Decimal('123.45'),
      nested: [new Prisma.Decimal('-0.25')],
      timestamp: new Date('2026-10-20T00:00:00.000Z'),
      id: 42n,
    }) as unknown as { value: number; nested: number[]; timestamp: string; id: string };

    expect(result).toEqual({
      value: 123.45,
      nested: [-0.25],
      timestamp: '2026-10-20T00:00:00.000Z',
      id: '42',
    });
  });
});
