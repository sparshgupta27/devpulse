import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (name: string) => {
      const value = cookieStore.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => {
      cookieStore.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    }
  })
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: vi.fn() } }
}));

const originalSecret = process.env.NEXTAUTH_SECRET;

describe("session signing", () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = "test-session-secret";
    cookieStore.clear();
    vi.resetModules();
  });

  afterEach(() => {
    process.env.NEXTAUTH_SECRET = originalSecret;
  });

  it("round-trips a session: setSession -> getSessionUserId", async () => {
    const { setSession, getSessionUserId } = await import("@/lib/session");

    setSession("user-123");

    expect(getSessionUserId()).toBe("user-123");
  });

  it("clearSession removes the session so getSessionUserId returns null", async () => {
    const { setSession, clearSession, getSessionUserId } = await import("@/lib/session");

    setSession("user-123");
    clearSession();

    expect(getSessionUserId()).toBeNull();
  });

  it("returns null for a tampered session cookie", async () => {
    const { setSession, getSessionUserId } = await import("@/lib/session");

    setSession("user-123");
    const tampered = cookieStore.get("devpulse_session")!.replace("user-123", "user-999");
    cookieStore.set("devpulse_session", tampered);

    expect(getSessionUserId()).toBeNull();
  });

  it("returns null when no session cookie is set", async () => {
    const { getSessionUserId } = await import("@/lib/session");
    expect(getSessionUserId()).toBeNull();
  });

  it("rejects a session signed with a different secret (e.g. after secret rotation)", async () => {
    const { setSession } = await import("@/lib/session");
    setSession("user-123");
    const signedCookie = cookieStore.get("devpulse_session")!;

    vi.resetModules();
    process.env.NEXTAUTH_SECRET = "a-different-secret";
    const { getSessionUserId } = await import("@/lib/session");
    cookieStore.set("devpulse_session", signedCookie);

    expect(getSessionUserId()).toBeNull();
  });

  it("round-trips OAuth state: createOAuthState -> validateOAuthState", async () => {
    const { createOAuthState, validateOAuthState } = await import("@/lib/session");

    const state = createOAuthState();

    expect(validateOAuthState(state)).toBe(true);
  });

  it("rejects OAuth state validation on replay (state cookie is consumed once)", async () => {
    const { createOAuthState, validateOAuthState } = await import("@/lib/session");

    const state = createOAuthState();
    validateOAuthState(state);

    expect(validateOAuthState(state)).toBe(false);
  });

  it("rejects a forged/mismatched OAuth state", async () => {
    const { createOAuthState, validateOAuthState } = await import("@/lib/session");

    createOAuthState();

    expect(validateOAuthState("forged-state-value")).toBe(false);
  });

  it("rejects OAuth state validation when no state was ever created", async () => {
    const { validateOAuthState } = await import("@/lib/session");
    expect(validateOAuthState("anything")).toBe(false);
  });
});
