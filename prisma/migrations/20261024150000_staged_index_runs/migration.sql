ALTER TABLE "Repo" ADD COLUMN "activeIndexRunId" TEXT;
ALTER TABLE "IndexRun" ADD COLUMN "embeddingModel" TEXT;
ALTER TABLE "CodeChunk" ADD COLUMN "runId" TEXT;
ALTER TABLE "CodeChunk" ADD COLUMN "contentHash" TEXT;

CREATE INDEX "CodeChunk_repoId_runId_idx" ON "CodeChunk"("repoId", "runId");
CREATE INDEX "CodeChunk_runId_idx" ON "CodeChunk"("runId");

-- Existing indexes were built by the latest completed run, using Gemini embeddings.
UPDATE "IndexRun" SET "embeddingModel" = 'gemini-embedding-001' WHERE "status" = 'complete';

UPDATE "Repo" r SET "activeIndexRunId" = (
  SELECT ir."id" FROM "IndexRun" ir
  WHERE ir."repoId" = r."id" AND ir."status" = 'complete'
  ORDER BY ir."startedAt" DESC LIMIT 1
);

UPDATE "CodeChunk" c SET "runId" = r."activeIndexRunId"
FROM "Repo" r WHERE r."id" = c."repoId" AND r."activeIndexRunId" IS NOT NULL;
