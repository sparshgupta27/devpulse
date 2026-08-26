import { createClient } from "redis";

const redis = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379"
});

let connectPromise: Promise<unknown> | null = null;

redis.on("error", (error) => {
  console.error("Redis error:", error);
});

export async function ensureRedisConnection() {
  if (redis.isOpen) return;

  connectPromise ??= redis.connect().finally(() => {
    connectPromise = null;
  });

  await connectPromise;
}

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds = 300
): Promise<T> {
  try {
    await ensureRedisConnection();
    const cached = await redis.get(key);
    if (cached) return JSON.parse(cached) as T;
  } catch (error) {
    console.error("Redis read failed; using fresh data:", error);
  }

  const fresh = await fetcher();

  try {
    await ensureRedisConnection();
    await redis.setEx(key, ttlSeconds, JSON.stringify(fresh));
  } catch (error) {
    console.error("Redis write failed; returning fresh data:", error);
  }

  return fresh;
}

export async function closeRedis() {
  if (redis.isOpen) await redis.quit();
}

export { redis };
