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
import { rateLimitGuard } from "@/lib/rate-limit";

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

/**
 * Attaches per-file signals already tracked elsewhere in DevPulse (churn count
 * and top contributor, from FileChange rows) so the graph can highlight risk
 * concentration instead of just showing import structure. Demo repos graph a
 * local filesystem walk of this project's own source, whose paths don't match
 * the demo FileChange rows' fake paths - those nodes simply get zero signal,
 * same as a freshly-connected real repo with no history yet.
 */
async function enrichWithFileSignals<T extends { nodes: { id: string }[] }>(
  repoId: string,
  graph: T
): Promise<T & { nodes: (T["nodes"][number] & { churn: number; topContributor: string | null })[] }> {
  const stats = await prisma.fileChange.groupBy({
    by: ["path", "authorLogin"],
    where: { repoId },
    _count: { _all: true }
  });

  const churnByPath = new Map<string, number>();
  const topAuthorByPath = new Map<string, { author: string; count: number }>();

  for (const row of stats) {
    const count = row._count._all;
    churnByPath.set(row.path, (churnByPath.get(row.path) ?? 0) + count);

    const current = topAuthorByPath.get(row.path);
    if (!current || count > current.count) {
      topAuthorByPath.set(row.path, { author: row.authorLogin, count });
    }
  }

  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      churn: churnByPath.get(node.id) ?? 0,
      topContributor: topAuthorByPath.get(node.id)?.author ?? null
    }))
  };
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
  const limited = await rateLimitGuard(request, "codebase-graph");
  if (limited) return limited;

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
        const localGraph = buildDependencyGraph(allPaths, filesWithContent, truncated, aliases);
        return enrichWithFileSignals(repo.id, localGraph);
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
      const remoteGraph = buildDependencyGraph(allPaths, filesWithContent, truncated, aliases);

      return enrichWithFileSignals(repo.id, remoteGraph);
    },
    1800
  );

  return NextResponse.json(graph);
}
