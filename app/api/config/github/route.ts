import { NextResponse } from "next/server";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await rateLimitGuard(request, "config-github");
  if (limited) return limited;

  return NextResponse.json({
    configured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    callbackUrl: `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/api/auth/github/callback`
  });
}
