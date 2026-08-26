import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await rateLimitGuard(request, "auth-session");
  if (limited) return limited;

  const user = await getCurrentUser();

  return NextResponse.json({
    authenticated: Boolean(user),
    user
  });
}
