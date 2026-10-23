import { ensureRedisConnection, redis } from "@/lib/redis";

const REDIS_TIMEOUT_MS = 1500;

function withTimeout<T>(promise: Promise<T>) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("rate limit check timed out")), REDIS_TIMEOUT_MS))
  ]);
}

export function clientKey(request: Request, userId: string | null) {
  if (userId) return `user:${userId}`;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `ip:${forwarded || request.headers.get("x-real-ip") || "unknown"}`;
}

// Fixed-window counter. Fails open: a Redis outage shouldn't take the feature down with it.
export async function checkRateLimit(name: string, key: string, limit: number, windowSeconds: number) {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const bucket = `ratelimit:${name}:${key}:${window}`;

  try {
    const count = await withTimeout(
      (async () => {
        await ensureRedisConnection();
        const value = await redis.incr(bucket);
        if (value === 1) await redis.expire(bucket, windowSeconds);
        return value;
      })()
    );
    const retryAfterSeconds = (window + 1) * windowSeconds - Math.floor(Date.now() / 1000);
    return { allowed: count <= limit, retryAfterSeconds };
  } catch (error) {
    console.error("Rate limit check failed; allowing request:", error);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
