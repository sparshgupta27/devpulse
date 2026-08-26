import { NextResponse } from "next/server";
import { clearSession } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = await rateLimitGuard(request, "auth-logout");
  if (limited) return limited;

  clearSession();

  return NextResponse.json({ status: "ok" });
}
