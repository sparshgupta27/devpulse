import { NextResponse } from "next/server";
import { getDashboardAnalytics } from "@/lib/analytics";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = getSessionUserId();

  if (!userId) {
    return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
  }

  const analytics = await getDashboardAnalytics(userId);

  return NextResponse.json(analytics);
}
