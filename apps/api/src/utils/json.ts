function normalizeJsonValue(candidate: unknown): unknown {
  if (typeof candidate === 'bigint') return candidate.toString();
  if (candidate instanceof Date) return candidate.toISOString();
  if (candidate && typeof candidate === 'object' && 'toNumber' in candidate && typeof candidate.toNumber === 'function') {
    return candidate.toNumber();
  }
  if (Array.isArray(candidate)) return candidate.map(normalizeJsonValue);
  if (candidate && typeof candidate === 'object') {
    return Object.fromEntries(Object.entries(candidate).map(([key, value]) => [key, normalizeJsonValue(value)]));
  }
  return candidate;
}

export function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(normalizeJsonValue(value))) as T;
}

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}
