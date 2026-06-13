import { NextRequest, NextResponse } from "next/server";
import {
  ingestPullRequest,
  ingestPullRequestReview,
  ingestPush,
  isGitHubWebhookConfigured,
  storeGitHubEvent,
  verifyGitHubSignature
} from "@/lib/webhook";

export const dynamic = "force-dynamic";

const supportedEvents = new Set(["push", "pull_request", "pull_request_review"]);

export async function POST(request: NextRequest) {
  if (!isGitHubWebhookConfigured()) {
    return NextResponse.json(
      { message: "GITHUB_WEBHOOK_SECRET is required before accepting webhook events." },
      { status: 503 }
    );
  }

  const body = await request.text();
  const event = request.headers.get("x-github-event") ?? "unknown";
  const deliveryId = request.headers.get("x-github-delivery");
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyGitHubSignature(body, signature)) {
    return NextResponse.json({ message: "Invalid GitHub signature." }, { status: 401 });
  }

  // Guard against malformed JSON
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  // Only store events we know how to process; skip unknown event types
  // to avoid filling the database with noise from misconfigured webhooks.
  if (!supportedEvents.has(event)) {
    return NextResponse.json({ status: "ignored", event });
  }

  // Validate that the payload has a repository object before persisting
  const repository = (payload as { repository?: unknown }).repository;
  if (
    !repository ||
    typeof repository !== "object" ||
    !("id" in (repository as Record<string, unknown>)) ||
    !("full_name" in (repository as Record<string, unknown>)) ||
    !("owner" in (repository as Record<string, unknown>))
  ) {
    return NextResponse.json({ message: "Payload missing required repository fields." }, { status: 422 });
  }

  await storeGitHubEvent(event, deliveryId, payload);

  try {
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
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingestion failed";
    return NextResponse.json({ status: "error", event, message }, { status: 500 });
  }

  return NextResponse.json({ status: "ignored", event });
}
