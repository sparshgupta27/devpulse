import { NextResponse } from "next/server";
import { getDashboardAnalytics } from "@/lib/analytics";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const repoId = url.searchParams.get("repoId");
  const analytics = await getDashboardAnalytics(getSessionUserId(), repoId);

  return NextResponse.json(analytics);
}
