import { createClient } from "redis";
import { env } from "../config/env";
import { logger } from "../config/logger";

/**
 * Tiny shared key-value store with expiry. Uses Redis when REDIS_URL is set —
 * REQUIRED when more than one Node process runs (PM2 cluster, several
 * servers), otherwise a CAPTCHA issued by one process cannot be checked by
 * another. Falls back to process memory for a single instance / development.
 */
type RedisClient = ReturnType<typeof createClient>;

export const redis: RedisClient | null = env.REDIS_URL ? createClient({ url: env.REDIS_URL }) : null;
if (redis) {
  redis.on("error", (err) => logger.error({ err }, "Redis client error"));
  redis.connect().catch((err) => logger.error({ err }, "Redis connect failed"));
}

const memory = new Map<string, { value: string; expiresAt: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of memory) if (v.expiresAt < now) memory.delete(k);
}, 60_000).unref();

const useRedis = () => !!redis && redis.isReady;

export async function kvSet(key: string, value: string, ttlSeconds: number) {
  if (useRedis()) {
    await redis!.set(key, value, { EX: ttlSeconds });
    return;
  }
  if (memory.size > 100_000) memory.delete(memory.keys().next().value as string);
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function kvGet(key: string): Promise<string | null> {
  if (useRedis()) return redis!.get(key);
  const v = memory.get(key);
  return v && v.expiresAt > Date.now() ? v.value : null;
}

/** Reads and deletes in one step (one-time tokens). */
export async function kvTake(key: string): Promise<string | null> {
  if (useRedis()) return redis!.getDel(key);
  const v = memory.get(key);
  memory.delete(key);
  return v && v.expiresAt > Date.now() ? v.value : null;
}
