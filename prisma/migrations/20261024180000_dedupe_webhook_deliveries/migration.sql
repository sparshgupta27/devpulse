-- GitHub redelivers webhooks on timeouts and manual retries; the delivery id identifies duplicates.
CREATE UNIQUE INDEX "GitHubEvent_githubId_key" ON "GitHubEvent"("githubId");
