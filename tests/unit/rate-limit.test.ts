import { beforeEach, describe, expect, it, vi } from "vitest";

const counters = new Map<string, number>();
const redisMock = {
  incr: vi.fn(async (key: string) => {
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);
    return next;
  }),
  expire: vi.fn(async () => true)
};

vi.mock("@/lib/redis", () => ({
  redis: redisMock,
  ensureRedisConnection: vi.fn(async () => undefined)
}));

beforeEach(() => {
  counters.clear();
  redisMock.incr.mockClear();
  redisMock.expire.mockClear();
});

describe("checkRateLimit", () => {
  it("allows requests up to the limit and blocks the next one", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");

    const results = [];
    for (let i = 0; i < 4; i += 1) results.push(await checkRateLimit("qa", "user:1", 3, 600));

    expect(results.map((result) => result.allowed)).toEqual([true, true, true, false]);
    expect(results[3].retryAfterSeconds).toBeGreaterThan(0);
    expect(results[3].retryAfterSeconds).toBeLessThanOrEqual(600);
  });

  it("sets the window expiry only when the bucket is first created", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");

    await checkRateLimit("qa", "user:2", 5, 600);
    await checkRateLimit("qa", "user:2", 5, 600);

    expect(redisMock.expire).toHaveBeenCalledTimes(1);
  });

  it("keeps separate counters per client", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");

    await checkRateLimit("qa", "user:a", 1, 600);
    const other = await checkRateLimit("qa", "user:b", 1, 600);

    expect(other.allowed).toBe(true);
  });

  it("fails open when Redis errors", async () => {
    redisMock.incr.mockRejectedValueOnce(new Error("connection refused"));
    const { checkRateLimit } = await import("@/lib/rate-limit");

    expect((await checkRateLimit("qa", "user:3", 1, 600)).allowed).toBe(true);
  });
});

describe("clientKey", () => {
  it("prefers the signed-in user, then the first forwarded IP", async () => {
    const { clientKey } = await import("@/lib/rate-limit");
    const request = new Request("http://localhost/api", { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } });

    expect(clientKey(request, "u1")).toBe("user:u1");
    expect(clientKey(request, null)).toBe("ip:203.0.113.7");
  });
});
