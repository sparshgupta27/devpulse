import { NextResponse } from "next/server";
import { getDashboardAnalytics } from "@/lib/analytics";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const analytics = await getDashboardAnalytics(getSessionUserId());

  return NextResponse.json(analytics);
}
