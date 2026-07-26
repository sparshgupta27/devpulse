import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ignoredDirectories = new Set([".git", ".next", "node_modules", ".turbo", "coverage"]);
const ignoredFiles = new Set(["package-lock.json"]);
const searchableExtensions = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".prisma", ".md", ".yml", ".json"]);

type SearchResult = {
  file: string;
  line: number;
  preview: string;
};

const MAX_FILES_TO_SCAN = 1000;
const MAX_FILE_BYTES = 200 * 1024; // 200 KB

async function collectFiles(directory: string, root: string, filesFoundRef: { count: number }): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (filesFoundRef.count >= MAX_FILES_TO_SCAN) break;

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (ignoredDirectories.has(entry.name)) continue;
      const nested = await collectFiles(fullPath, root, filesFoundRef);
      files.push(...nested);
      continue;
    }

    if (ignoredFiles.has(entry.name) || !searchableExtensions.has(path.extname(entry.name))) {
      continue;
    }

    try {
      const st = await stat(fullPath);
      if (!st.isFile() || st.size > MAX_FILE_BYTES) continue;
    } catch (e) {
      continue;
    }

    filesFoundRef.count += 1;
    files.push(path.relative(root, fullPath).replace(/\\/g, "/"));
  }

  return files;
}

export async function GET(request: NextRequest) {
  const userId = getSessionUserId();
  const rawQuery = request.nextUrl.searchParams.get("q")?.trim();
  const query = rawQuery?.toLowerCase() ?? "";

  // Avoid expensive searches on tiny queries
  if (!query || query.length < 3) {
    return NextResponse.json({ results: [] });
  }

  const results: SearchResult[] = [];

  const requestedRepoId = request.nextUrl.searchParams.get("repoId");

  // 1. Query database records for matched PRs and file changes within the active repositories
  try {
    const repoWhere = userId
      ? {
          members: {
            some: {
              userId
            }
          },
          ...(requestedRepoId && requestedRepoId !== "all" ? { id: requestedRepoId } : {})
        }
      : {
          githubId: {
            startsWith: "demo-repo-"
          },
          ...(requestedRepoId && requestedRepoId !== "all" ? { id: requestedRepoId } : {})
        };

    const repos = await prisma.repo.findMany({
      where: repoWhere,
      select: {
        id: true,
        name: true,
        fullName: true
      }
    });

    const repoIds = repos.map((r) => r.id);

    if (repoIds.length > 0) {
      const [dbPRs, dbFiles] = await Promise.all([
        prisma.pullRequest.findMany({
          where: {
            repoId: { in: repoIds },
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { authorLogin: { contains: query, mode: "insensitive" } }
            ]
          },
          take: 20
        }),
        prisma.fileChange.findMany({
          where: {
            repoId: { in: repoIds },
            path: { contains: query, mode: "insensitive" }
          },
          take: 20
        })
      ]);

      for (const pr of dbPRs) {
        const repo = repos.find((r) => r.id === pr.repoId);
        results.push({
          file: `${repo?.fullName ?? "repo"}/pulls/${pr.number}`,
          line: pr.number,
          preview: `[PR #${pr.number}] ${pr.title} (by ${pr.authorLogin})`
        });
      }

      for (const fc of dbFiles) {
        const repo = repos.find((r) => r.id === fc.repoId);
        results.push({
          file: `${repo?.fullName ?? "repo"}/${fc.path}`,
          line: 1,
          preview: `[File Change] Commit ${fc.commitSha.slice(0, 7)} by ${fc.authorLogin} (+${fc.additions} -${fc.deletions})`
        });
      }
    }
  } catch (err) {
    console.error("Database search error:", err);
  }

  // 2. Query local files in the DevPulse repository itself to support dashboard code queries (e.g. "webhook")
  if (results.length < 12) {
    try {
      const root = process.cwd();
      const files = await collectFiles(root, root, { count: 0 });

      for (const file of files) {
        try {
          const content = await readFile(path.join(root, file), "utf8");
          const lines = content.split(/\r?\n/);

          for (const [index, line] of lines.entries()) {
            if (line.toLowerCase().includes(query)) {
              results.push({
                file,
                line: index + 1,
                preview: line.trim().slice(0, 180)
              });
            }
          }
        } catch {
          // Skip unreadable files
          continue;
        }

        if (results.length >= 100) break; // cap local scanning matches
      }
    } catch (err) {
      console.error("Local codebase search error:", err);
    }
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}

