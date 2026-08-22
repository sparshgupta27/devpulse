import { NextResponse } from "next/server";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { cachedFetch } from "@/lib/redis";
import {
  buildDependencyGraph,
  ignoredDirectories,
  maxGraphFileBytes,
  maxGraphFiles,
  parseableExtensions,
  parsePathAliases,
  type PathAlias
} from "@/lib/depgraph";
import { fetchGitHubFileContent, fetchGitHubRepoTree } from "@/lib/github";

export const dynamic = "force-dynamic";

async function getAccessibleRepo(userId: string | null, requestedRepoId?: string | null) {
  if (!requestedRepoId || requestedRepoId === "all") return null;

  const where = userId
    ? { OR: [{ members: { some: { userId } } }, { githubId: { startsWith: "demo-repo-" } }] }
    : { githubId: { startsWith: "demo-repo-" } };

  return prisma.repo.findFirst({
    where: { ...where, id: requestedRepoId },
    select: {
      id: true,
      owner: true,
      name: true,
      githubId: true,
      members: {
        where: { user: { githubAccessToken: { not: null } } },
        select: { user: { select: { githubAccessToken: true } } },
        take: 1
      }
    }
  });
}

function isIgnoredPath(filePath: string): boolean {
  return filePath.split("/").some((part) => ignoredDirectories.has(part));
}

async function walkLocalRepo(root: string) {
  const allPaths: string[] = [];
  const filesWithContent: { path: string; content: string }[] = [];
  let parsedCount = 0;
  let truncated = false;

  async function walk(directory: string) {
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }

      const relativePath = path.relative(root, fullPath).replace(/\\/g, "/");
      allPaths.push(relativePath);

      if (!parseableExtensions.has(path.extname(entry.name))) continue;
      if (parsedCount >= maxGraphFiles) {
        truncated = true;
        continue;
      }

      try {
        const fileStats = await stat(fullPath);
        if (!fileStats.isFile() || fileStats.size > maxGraphFileBytes) continue;
        const content = await readFile(fullPath, "utf8");
        filesWithContent.push({ path: relativePath, content });
        parsedCount += 1;
      } catch {
        // Ignore files that disappear or cannot be decoded while walking.
      }
    }
  }

  await walk(root);
  return { allPaths, filesWithContent, truncated };
}

async function loadLocalAliases(root: string): Promise<PathAlias[]> {
  for (const configName of ["tsconfig.json", "jsconfig.json"]) {
    try {
      const content = await readFile(path.join(root, configName), "utf8");
      return parsePathAliases(content);
    } catch {
      // Try the next config name.
    }
  }
  return [];
}

async function loadRemoteAliases(
  owner: string,
  name: string,
  token: string,
  allPaths: string[]
): Promise<PathAlias[]> {
  for (const configName of ["tsconfig.json", "jsconfig.json"]) {
    if (!allPaths.includes(configName)) continue;
    try {
      const content = await fetchGitHubFileContent(owner, name, configName, token);
      return parsePathAliases(content);
    } catch {
      // Try the next config name.
    }
  }
  return [];
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const current = cursor++;
      results[current] = await fn(items[current]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedRepoId = url.searchParams.get("repoId");
  const repo = await getAccessibleRepo(getSessionUserId(), requestedRepoId);

  if (!repo) {
    return NextResponse.json({ error: "Select a specific repository first." }, { status: 404 });
  }

  const graph = await cachedFetch(
    `graph:${repo.id}`,
    async () => {
      if (repo.githubId.startsWith("demo-repo-")) {
        const { allPaths, filesWithContent, truncated } = await walkLocalRepo(process.cwd());
        const aliases = await loadLocalAliases(process.cwd());
        return buildDependencyGraph(allPaths, filesWithContent, truncated, aliases);
      }

      const token = repo.members[0]?.user.githubAccessToken;
      if (!token) {
        return { nodes: [], edges: [], truncated: false, error: "No GitHub token available for this repo." };
      }

      const tree = await fetchGitHubRepoTree(repo.owner, repo.name, token);
      const allPaths = tree.filter((item) => !isIgnoredPath(item.path)).map((item) => item.path);

      const parseableItems = tree.filter((item) => {
        if (isIgnoredPath(item.path)) return false;
        const ext = "." + (item.path.split(".").pop() ?? "").toLowerCase();
        if (!parseableExtensions.has(ext)) return false;
        if (item.size && item.size > maxGraphFileBytes) return false;
        return true;
      });

      const truncated = parseableItems.length > maxGraphFiles;
      const limitedItems = truncated ? parseableItems.slice(0, maxGraphFiles) : parseableItems;

      const fetched = await mapWithConcurrency(limitedItems, 8, async (item) => {
        try {
          const content = await fetchGitHubFileContent(repo.owner, repo.name, item.path, token);
          return { path: item.path, content };
        } catch {
          return null;
        }
      });

      const filesWithContent = fetched.filter((file): file is { path: string; content: string } => file !== null);
      const aliases = await loadRemoteAliases(repo.owner, repo.name, token, allPaths);

      return buildDependencyGraph(allPaths, filesWithContent, truncated, aliases);
    },
    1800
  );

  return NextResponse.json(graph);
}
