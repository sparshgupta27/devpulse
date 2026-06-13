CREATE UNIQUE INDEX "FileChange_repoId_path_commitSha_key" ON "FileChange"("repoId", "path", "commitSha");
