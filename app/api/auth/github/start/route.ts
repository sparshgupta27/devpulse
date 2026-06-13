import { NextResponse } from "next/server";
import { createOAuthState } from "@/lib/session";
import { getGitHubOAuthConfig } from "@/lib/github";

export async function GET() {
  try {
    const config = getGitHubOAuthConfig();
    const state = createOAuthState();
    const url = new URL("https://github.com/login/oauth/authorize");

    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.callbackUrl);
    url.searchParams.set("scope", config.scopes);
    url.searchParams.set("state", state);

    return NextResponse.redirect(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub OAuth setup failed.";
    return NextResponse.json({ status: "error", message }, { status: 500 });
  }
}
