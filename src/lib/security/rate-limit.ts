import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, maxRequests?: number, windowMs?: number): void {
  const env = getEnv();
  const limit = maxRequests ?? env.rateLimitMaxRequests;
  const window = windowMs ?? env.rateLimitWindowMs;
  const now = Date.now();

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + window });
    return;
  }

  if (existing.count >= limit) {
    throw new AppError(
      'Rate limit exceeded. Please wait before repeating this request.',
      429,
      'RATE_LIMIT_EXCEEDED'
    );
  }

  existing.count += 1;
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
