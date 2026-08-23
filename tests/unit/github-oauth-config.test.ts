import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getGitHubOAuthConfig } from "@/lib/github";

const originalEnv = { ...process.env };

describe("getGitHubOAuthConfig", () => {
  beforeEach(() => {
    process.env.GITHUB_CLIENT_ID = "client-id";
    process.env.GITHUB_CLIENT_SECRET = "client-secret";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("builds a callback URL from NEXTAUTH_URL", () => {
    process.env.NEXTAUTH_URL = "https://devpulse.example.com";

    expect(getGitHubOAuthConfig()).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
      callbackUrl: "https://devpulse.example.com/api/auth/github/callback",
      scopes: "read:user user:email repo admin:repo_hook"
    });
  });

  it("defaults to localhost:3000 when NEXTAUTH_URL is unset", () => {
    delete process.env.NEXTAUTH_URL;

    expect(getGitHubOAuthConfig().callbackUrl).toBe("http://localhost:3000/api/auth/github/callback");
  });

  it("respects a custom GITHUB_OAUTH_SCOPES override", () => {
    process.env.GITHUB_OAUTH_SCOPES = "read:user repo";

    expect(getGitHubOAuthConfig().scopes).toBe("read:user repo");
  });

  it("throws when GITHUB_CLIENT_ID is missing", () => {
    delete process.env.GITHUB_CLIENT_ID;
    expect(() => getGitHubOAuthConfig()).toThrow(/GITHUB_CLIENT_ID/);
  });

  it("throws when GITHUB_CLIENT_SECRET is missing", () => {
    delete process.env.GITHUB_CLIENT_SECRET;
    expect(() => getGitHubOAuthConfig()).toThrow(/GITHUB_CLIENT_SECRET/);
  });
});
