import type { FastifyRequest } from 'fastify';
import { AppError } from '../utils/errors.js';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 15;

const buckets = new Map<string, RateLimitBucket>();

function extractKey(request: FastifyRequest): string {
  const ip = request.ip || 'unknown';
  const body = request.body as { email?: unknown } | undefined;
  const email =
    typeof body?.email === 'string' && body.email.trim().length > 0
      ? body.email.trim().toLowerCase()
      : 'anonymous';
  return `${ip}:${email}`;
}

function pruneExpired(now: number): void {
  if (buckets.size < 200) return;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

/**
 * RNF-001 (Segurança): proteção leve contra força bruta no endpoint de login
 * sem depender de Redis externo no MVP.
 */
export async function loginRateLimit(request: FastifyRequest): Promise<void> {
  const now = Date.now();
  pruneExpired(now);

  const key = extractKey(request);
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }

  existing.count += 1;

  if (existing.count > MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new AppError(
      429,
      'TOO_MANY_REQUESTS',
      `Muitas tentativas de login. Aguarde ${retryAfterSeconds}s e tente novamente.`
    );
  }
}

export function resetLoginRateLimitForKey(request: FastifyRequest): void {
  buckets.delete(extractKey(request));
}

export function clearAllLoginRateLimits(): void {
  buckets.clear();
}
