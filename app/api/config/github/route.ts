import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    configured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    callbackUrl: `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/api/auth/github/callback`
  });
}
