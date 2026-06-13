import { NextRequest, NextResponse } from "next/server";
import {
  ingestPullRequest,
  ingestPullRequestReview,
  ingestPush,
  storeGitHubEvent,
  verifyGitHubSignature
} from "@/lib/webhook";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const event = request.headers.get("x-github-event") ?? "unknown";
  const deliveryId = request.headers.get("x-github-delivery");
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyGitHubSignature(body, signature)) {
    return NextResponse.json({ message: "Invalid GitHub signature." }, { status: 401 });
  }

  const payload = JSON.parse(body) as unknown;

  await storeGitHubEvent(event, deliveryId, payload);

  if (event === "push") {
    const result = await ingestPush(payload as Parameters<typeof ingestPush>[0]);
    return NextResponse.json({ status: "ok", event, fileChanges: result.changes });
  }

  if (event === "pull_request") {
    await ingestPullRequest(payload as Parameters<typeof ingestPullRequest>[0]);
    return NextResponse.json({ status: "ok", event });
  }

  if (event === "pull_request_review") {
    await ingestPullRequestReview(payload as Parameters<typeof ingestPullRequestReview>[0]);
    return NextResponse.json({ status: "ok", event });
  }

  return NextResponse.json({ status: "ignored", event });
}
