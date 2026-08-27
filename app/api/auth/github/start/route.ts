import { NextResponse } from "next/server";
import { createOAuthState, createSignedValue, oauthStateCookieName } from "@/lib/session";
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

    const response = NextResponse.redirect(url);
    response.cookies.set(oauthStateCookieName, createSignedValue(state), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 10,
      path: "/"
    });

    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub OAuth setup failed.";
    return NextResponse.json({ status: "error", message }, { status: 500 });
  }
}
