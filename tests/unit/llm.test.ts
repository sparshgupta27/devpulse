import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createCompletion = vi.fn();

vi.mock("groq-sdk", () => ({
  default: class MockGroq {
    chat = { completions: { create: createCompletion } };
  }
}));

const originalEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  createCompletion.mockReset();
  process.env.GROQ_API_KEY = "test-key";
  delete process.env.GROQ_MODEL;
});

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("getGroqClient", () => {
  it("throws a clear error when GROQ_API_KEY is not configured", async () => {
    delete process.env.GROQ_API_KEY;
    const { getGroqClient } = await import("@/lib/llm");

    expect(() => getGroqClient()).toThrow(/GROQ_API_KEY/);
  });

  it("constructs a client when GROQ_API_KEY is present", async () => {
    const { getGroqClient } = await import("@/lib/llm");
    expect(() => getGroqClient()).not.toThrow();
  });
});

describe("answerWithContext", () => {
  it("sends the question and code context to Groq and returns the answer", async () => {
    createCompletion.mockResolvedValue({ choices: [{ message: { content: "The answer is X." } }] });
    const { answerWithContext } = await import("@/lib/llm");

    const answer = await answerWithContext("Where is auth handled?", "[1] lib/session.ts:1-10\n...");

    expect(answer).toBe("The answer is X.");
    const callArgs = createCompletion.mock.calls[0][0];
    expect(callArgs.messages[1].content).toContain("Where is auth handled?");
    expect(callArgs.messages[1].content).toContain("lib/session.ts:1-10");
  });

  it("defaults to the openai/gpt-oss-20b model when GROQ_MODEL is unset", async () => {
    createCompletion.mockResolvedValue({ choices: [{ message: { content: "ok" } }] });
    const { answerWithContext } = await import("@/lib/llm");

    await answerWithContext("q", "c");

    expect(createCompletion.mock.calls[0][0].model).toBe("openai/gpt-oss-20b");
  });

  it("respects a GROQ_MODEL override", async () => {
    process.env.GROQ_MODEL = "llama-3.3-70b-versatile";
    createCompletion.mockResolvedValue({ choices: [{ message: { content: "ok" } }] });
    const { answerWithContext } = await import("@/lib/llm");

    await answerWithContext("q", "c");

    expect(createCompletion.mock.calls[0][0].model).toBe("llama-3.3-70b-versatile");
  });

  it("returns a fallback message when Groq responds with no content", async () => {
    createCompletion.mockResolvedValue({ choices: [{ message: { content: null } }] });
    const { answerWithContext } = await import("@/lib/llm");

    expect(await answerWithContext("q", "c")).toBe("Unable to generate an answer.");
  });

  it("propagates upstream API errors (e.g. an invalid/expired key) to the caller", async () => {
    createCompletion.mockRejectedValue(new Error("401 Invalid API Key"));
    const { answerWithContext } = await import("@/lib/llm");

    await expect(answerWithContext("q", "c")).rejects.toThrow(/Invalid API Key/);
  });
});
