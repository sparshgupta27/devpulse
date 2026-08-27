import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  exchangeCodeForToken,
  fetchGitHubUser,
  fetchPrimaryGitHubEmail
} from "@/lib/github";
import { createSignedValue, sessionCookieName, validateOAuthState } from "@/lib/session";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const errorParam = request.nextUrl.searchParams.get("error");
  const errorDescription = request.nextUrl.searchParams.get("error_description");

  if (errorParam) {
    console.error("GitHub returned OAuth error:", errorParam, errorDescription);
    const reason = encodeURIComponent(errorDescription || errorParam);
    return NextResponse.redirect(new URL(`/?auth=failed&reason=${reason}`, request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/?auth=failed&reason=missing_code", request.url));
  }

  if (!validateOAuthState(state)) {
    console.warn("OAuth state validation failed — cookie missing or mismatched");
    return NextResponse.redirect(new URL("/?auth=failed&reason=state_mismatch", request.url));
  }

  try {
    const accessToken = await exchangeCodeForToken(code);
    const githubUser = await fetchGitHubUser(accessToken);
    const primaryEmail = githubUser.email ?? (await fetchPrimaryGitHubEmail(accessToken));
    const email = primaryEmail ?? `${githubUser.login}@users.noreply.github.com`;

    const user = await prisma.user.upsert({
      where: { githubId: String(githubUser.id) },
      create: {
        email,
        name: githubUser.name ?? githubUser.login,
        githubId: String(githubUser.id),
        githubLogin: githubUser.login,
        githubAvatarUrl: githubUser.avatar_url,
        githubAccessToken: accessToken
      },
      update: {
        email,
        name: githubUser.name ?? githubUser.login,
        githubLogin: githubUser.login,
        githubAvatarUrl: githubUser.avatar_url,
        githubAccessToken: accessToken
      }
    });

    const response = NextResponse.redirect(new URL("/?auth=connected", request.url));
    response.cookies.set(sessionCookieName, createSignedValue(user.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/"
    });

    return response;
  } catch (error) {
    console.error("GitHub OAuth callback failed:", error);
    const reason = error instanceof Error ? encodeURIComponent(error.message) : "callback_error";
    return NextResponse.redirect(new URL(`/?auth=failed&reason=${reason}`, request.url));
  }
}
