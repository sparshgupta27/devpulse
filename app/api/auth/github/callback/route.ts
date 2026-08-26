import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  exchangeCodeForToken,
  fetchGitHubUser,
  fetchPrimaryGitHubEmail
} from "@/lib/github";
import { setSession, validateOAuthState } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const limited = await rateLimitGuard(request, "auth-github-callback");
  if (limited) return limited;

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  if (!code || !validateOAuthState(state)) {
    return NextResponse.redirect(new URL("/?auth=failed", request.url));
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

    setSession(user.id);

    return NextResponse.redirect(new URL("/?auth=connected", request.url));
  } catch (error) {
    console.error("GitHub OAuth callback failed:", error);
    return NextResponse.redirect(new URL("/?auth=failed", request.url));
  }
}
