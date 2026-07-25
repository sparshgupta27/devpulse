CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE "Repo" ADD COLUMN "codeIndexStatus" TEXT NOT NULL DEFAULT 'pending';

CREATE TABLE "CodeChunk" (
    "id" TEXT NOT NULL,
    "repoId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "functionName" TEXT,
    "content" TEXT NOT NULL,
    "startLine" INTEGER NOT NULL,
    "endLine" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "embedding" vector(1536),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CodeChunk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CodeChunk_repoId_idx" ON "CodeChunk"("repoId");

ALTER TABLE "CodeChunk" ADD CONSTRAINT "CodeChunk_repoId_fkey"
  FOREIGN KEY ("repoId") REFERENCES "Repo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
