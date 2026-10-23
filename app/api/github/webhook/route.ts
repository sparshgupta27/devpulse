import { NextRequest, NextResponse } from "next/server";
import { requestIndexingFromWebhook } from "@/lib/jobs/dispatch";
import { enqueueGitHubEvent } from "@/lib/queue";
import { isGitHubWebhookConfigured, storeGitHubEvent, verifyGitHubSignature } from "@/lib/webhook";

export const dynamic = "force-dynamic";

// Not rate limited: these are GitHub-triggered deliveries, not user requests -
// there's no session/IP identity to key on, and dropping a legitimate delivery
// would silently lose PR/commit data rather than just annoy a user. The HMAC
// signature check below is what actually gates this endpoint.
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

  try {
    const stored = await storeGitHubEvent(event, deliveryId, payload);
    if (!stored) return NextResponse.json({ message: "Repository not found." }, { status: 404 });
    const { repo, duplicate } = stored;
    if (duplicate) return NextResponse.json({ status: "duplicate", event, repoId: repo.id });

    await enqueueGitHubEvent({
      type: event as "push" | "pull_request" | "pull_request_review",
      repoId: repo.id,
      payload
    });

    // Keep the Code Q&A index fresh: a repo that has already been indexed once
    // should pick up new commits instead of silently answering from a stale snapshot.
    if (event === "push" && repo.codeIndexStatus === "complete") {
      await requestIndexingFromWebhook(repo.id);
    }

    return NextResponse.json({ status: "queued", event, repoId: repo.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingestion failed";
    return NextResponse.json({ status: "error", event, message }, { status: 500 });
  }

}
