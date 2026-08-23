import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

const originalEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.GEMINI_MODEL;
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

function mockGeminiResponse(text: string | null) {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      candidates: text === null ? [] : [{ content: { parts: [{ text }] } }]
    })
  });
}

describe("getGeminiApiKey", () => {
  it("throws a clear error when GEMINI_API_KEY is not configured", async () => {
    delete process.env.GEMINI_API_KEY;
    const { getGeminiApiKey } = await import("@/lib/llm");

    expect(() => getGeminiApiKey()).toThrow(/GEMINI_API_KEY/);
  });

  it("returns the key when GEMINI_API_KEY is present", async () => {
    const { getGeminiApiKey } = await import("@/lib/llm");
    expect(getGeminiApiKey()).toBe("test-key");
  });
});

describe("answerWithContext", () => {
  it("sends the question and code context to Gemini and returns the answer", async () => {
    mockGeminiResponse("The answer is X.");
    const { answerWithContext } = await import("@/lib/llm");

    const answer = await answerWithContext("Where is auth handled?", "[1] lib/session.ts:1-10\n...");

    expect(answer).toBe("The answer is X.");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("generativelanguage.googleapis.com");
    expect(url).toContain("key=test-key");
    const body = JSON.parse(options.body);
    expect(body.contents[0].parts[0].text).toContain("Where is auth handled?");
    expect(body.contents[0].parts[0].text).toContain("lib/session.ts:1-10");
  });

  it("defaults to the gemini-2.5-flash model when GEMINI_MODEL is unset", async () => {
    mockGeminiResponse("ok");
    const { answerWithContext } = await import("@/lib/llm");

    await answerWithContext("q", "c");

    expect(fetchMock.mock.calls[0][0]).toContain("/models/gemini-2.5-flash:generateContent");
  });

  it("respects a GEMINI_MODEL override", async () => {
    process.env.GEMINI_MODEL = "gemini-2.0-flash";
    mockGeminiResponse("ok");
    const { answerWithContext } = await import("@/lib/llm");

    await answerWithContext("q", "c");

    expect(fetchMock.mock.calls[0][0]).toContain("/models/gemini-2.0-flash:generateContent");
  });

  it("returns a fallback message when Gemini responds with no candidates", async () => {
    mockGeminiResponse(null);
    const { answerWithContext } = await import("@/lib/llm");

    expect(await answerWithContext("q", "c")).toBe("Unable to generate an answer.");
  });

  it("propagates upstream API errors (e.g. an invalid/expired key) to the caller", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "API key not valid"
    });
    const { answerWithContext } = await import("@/lib/llm");

    await expect(answerWithContext("q", "c")).rejects.toThrow(/401/);
  });
});
