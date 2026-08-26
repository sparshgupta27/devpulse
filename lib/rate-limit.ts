import { NextResponse } from "next/server";
import { redis, ensureRedisConnection } from "@/lib/redis";
import { getSessionUserId } from "@/lib/session";

const WINDOW_SECONDS = 600;
const MAX_REQUESTS = 5;

function getRequestIdentity(request: Request): string {
  const userId = getSessionUserId();
  if (userId) return `user:${userId}`;

  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim();
  return `ip:${ip ?? "anonymous"}`;
}

/**
 * 5 requests per 10 minutes, per (identity, route) pair - not a single
 * shared budget across every endpoint. A global cross-route counter would
 * starve legitimate use of one route (e.g. switching Insights tabs) just
 * because another route was called first; keying by route keeps each
 * endpoint's budget independent.
 *
 * Call at the top of a route handler, before any expensive work:
 *   const limited = await rateLimitGuard(request, "codebase-search");
 *   if (limited) return limited;
 */
export async function rateLimitGuard(request: Request, routeKey: string): Promise<NextResponse | null> {
  const key = `ratelimit:${getRequestIdentity(request)}:${routeKey}`;

  try {
    await ensureRedisConnection();
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }

    if (count > MAX_REQUESTS) {
      const ttl = await redis.ttl(key);
      const retryAfterSeconds = ttl > 0 ? ttl : WINDOW_SECONDS;
      const text = `Too many requests - try again in ${retryAfterSeconds}s.`;
      // Different routes in this app check either `.error` or `.message` on a
      // failed response (no single convention) - set both so the real reason
      // surfaces everywhere instead of falling through to a generic fallback.
      return NextResponse.json(
        { error: text, message: text },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    return null;
  } catch (error) {
    // Redis unavailable - fail open. Losing rate limiting temporarily is
    // preferable to taking the whole app down with it.
    console.error("Rate limit check failed; allowing request:", error);
    return null;
  }
}
