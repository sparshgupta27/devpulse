import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isGitHubWebhookConfigured, verifyGitHubSignature } from "@/lib/webhook";

const secret = "test-webhook-secret";
const originalSecret = process.env.GITHUB_WEBHOOK_SECRET;

function signBody(body: string, withSecret = secret) {
  return `sha256=${createHmac("sha256", withSecret).update(body).digest("hex")}`;
}

describe("verifyGitHubSignature", () => {
  beforeEach(() => {
    process.env.GITHUB_WEBHOOK_SECRET = secret;
  });

  afterEach(() => {
    process.env.GITHUB_WEBHOOK_SECRET = originalSecret;
  });

  it("accepts a correctly signed body", () => {
    const body = JSON.stringify({ hello: "world" });
    expect(verifyGitHubSignature(body, signBody(body))).toBe(true);
  });

  it("rejects a body signed with the wrong secret", () => {
    const body = JSON.stringify({ hello: "world" });
    expect(verifyGitHubSignature(body, signBody(body, "wrong-secret"))).toBe(false);
  });

  it("rejects a signature for a different body (tamper detection)", () => {
    const signature = signBody(JSON.stringify({ hello: "world" }));
    expect(verifyGitHubSignature(JSON.stringify({ hello: "tampered" }), signature)).toBe(false);
  });

  it("rejects a missing signature", () => {
    expect(verifyGitHubSignature("{}", null)).toBe(false);
  });

  it("rejects a signature missing the sha256= prefix", () => {
    const body = "{}";
    const raw = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyGitHubSignature(body, raw)).toBe(false);
  });

  it("rejects any signature when GITHUB_WEBHOOK_SECRET is not configured", () => {
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const body = "{}";
    expect(verifyGitHubSignature(body, signBody(body))).toBe(false);
  });

  it("does not throw on a malformed/short signature (timingSafeEqual length mismatch)", () => {
    expect(() => verifyGitHubSignature("{}", "sha256=short")).not.toThrow();
    expect(verifyGitHubSignature("{}", "sha256=short")).toBe(false);
  });
});

describe("isGitHubWebhookConfigured", () => {
  afterEach(() => {
    process.env.GITHUB_WEBHOOK_SECRET = originalSecret;
  });

  it("is true when GITHUB_WEBHOOK_SECRET is set", () => {
    process.env.GITHUB_WEBHOOK_SECRET = secret;
    expect(isGitHubWebhookConfigured()).toBe(true);
  });

  it("is false when GITHUB_WEBHOOK_SECRET is unset", () => {
    delete process.env.GITHUB_WEBHOOK_SECRET;
    expect(isGitHubWebhookConfigured()).toBe(false);
  });
});
