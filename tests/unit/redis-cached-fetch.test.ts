import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MockRedisClient = {
  isOpen: boolean;
  connect: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  setEx: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  quit: ReturnType<typeof vi.fn>;
};

let mockClient: MockRedisClient;

vi.mock("redis", () => ({
  createClient: () => mockClient
}));

beforeEach(() => {
  vi.resetModules();
  mockClient = {
    isOpen: false,
    connect: vi.fn().mockImplementation(async () => {
      mockClient.isOpen = true;
    }),
    get: vi.fn(),
    setEx: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    quit: vi.fn().mockResolvedValue(undefined)
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cachedFetch", () => {
  it("returns the cached value without calling the fetcher on a cache hit", async () => {
    mockClient.get.mockResolvedValue(JSON.stringify({ hit: true }));
    const { cachedFetch } = await import("@/lib/redis");
    const fetcher = vi.fn().mockResolvedValue({ hit: false });

    const result = await cachedFetch("key", fetcher);

    expect(result).toEqual({ hit: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the fetcher and writes the result to cache on a miss", async () => {
    mockClient.get.mockResolvedValue(null);
    const { cachedFetch } = await import("@/lib/redis");
    const fetcher = vi.fn().mockResolvedValue({ fresh: true });

    const result = await cachedFetch("key", fetcher, 120);

    expect(result).toEqual({ fresh: true });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(mockClient.setEx).toHaveBeenCalledWith("key", 120, JSON.stringify({ fresh: true }));
  });

  it("falls back to a fresh fetch when the Redis read fails", async () => {
    mockClient.get.mockRejectedValue(new Error("connection reset"));
    const { cachedFetch } = await import("@/lib/redis");
    const fetcher = vi.fn().mockResolvedValue({ fresh: true });

    const result = await cachedFetch("key", fetcher);

    expect(result).toEqual({ fresh: true });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("still returns the fresh result when the Redis write fails", async () => {
    mockClient.get.mockResolvedValue(null);
    mockClient.setEx.mockRejectedValue(new Error("connection reset"));
    const { cachedFetch } = await import("@/lib/redis");
    const fetcher = vi.fn().mockResolvedValue({ fresh: true });

    const result = await cachedFetch("key", fetcher);

    expect(result).toEqual({ fresh: true });
  });

  it("propagates an error thrown by the fetcher itself", async () => {
    mockClient.get.mockResolvedValue(null);
    const { cachedFetch } = await import("@/lib/redis");
    const fetcher = vi.fn().mockRejectedValue(new Error("upstream API failed"));

    await expect(cachedFetch("key", fetcher)).rejects.toThrow("upstream API failed");
  });

  it("only connects once across multiple calls (reuses the open connection)", async () => {
    mockClient.get.mockResolvedValue(null);
    const { cachedFetch } = await import("@/lib/redis");

    await cachedFetch("key1", async () => "a");
    await cachedFetch("key2", async () => "b");

    expect(mockClient.connect).toHaveBeenCalledOnce();
  });
});
