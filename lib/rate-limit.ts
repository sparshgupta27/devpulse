import { redis, ensureRedisConnection } from "@/lib/redis";

const WINDOW_SECONDS = 600;
const MAX_REQUESTS = 5;

/**
 * true if this call is still within budget (and counts against it); false
 * once 5 calls for this identity+key have happened in the current 10-minute
 * window. Fails open (returns true) if Redis is unreachable.
 */
export async function withinRateLimit(identity: string, key: string): Promise<boolean> {
  const redisKey = `ratelimit:${identity}:${key}`;

  try {
    await ensureRedisConnection();
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.expire(redisKey, WINDOW_SECONDS);
    }
    return count <= MAX_REQUESTS;
  } catch (error) {
    console.error("Rate limit check failed; allowing the call:", error);
    return true;
  }
}
