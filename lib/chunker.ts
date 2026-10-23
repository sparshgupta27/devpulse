import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export type CodeChunkInput = {
  filePath: string;
  content: string;
  startLine: number;
  endLine: number;
  language: string;
  functionName?: string;
};

const languages: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".py": "python",
  ".go": "go",
  ".java": "java",
  ".rs": "rust",
  ".css": "css",
  ".prisma": "prisma",
  ".yml": "yaml",
  ".yaml": "yaml"
};

const ignoredDirectories = new Set([".git", ".next", "node_modules", "dist", "build", "coverage", ".cache"]);
const ignoredFiles = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml"]);
const maxFiles = 300;
const maxFileBytes = 150 * 1024;

function chunkFile(content: string, filePath: string, language: string): CodeChunkInput[] {
  const lines = content.split(/\r?\n/);
  const chunks: CodeChunkInput[] = [];
  const chunkSize = 60;
  const overlap = 10;

  for (let start = 0; start < lines.length; start += chunkSize - overlap) {
    const end = Math.min(start + chunkSize, lines.length);
    const chunkContent = lines.slice(start, end).join("\n");
    if (chunkContent.trim().length < 80) continue;

    const functionMatch = chunkContent.match(/(?:function|class|const|async function|export function|export const)\s+([A-Za-z_$][\w$]*)/);
    chunks.push({
      filePath,
      content: chunkContent,
      startLine: start + 1,
      endLine: end,
      language,
      functionName: functionMatch?.[1]
    });
  }

  return chunks;
}

export async function chunkRepository(root: string) {
  const chunks: CodeChunkInput[] = [];
  let filesSeen = 0;

  async function walk(current: string) {
    const entries = await readdir(current, { withFileTypes: true });

    for (const entry of entries) {
      if (filesSeen >= maxFiles) break;

      const fullPath = path.join(current, entry.name);
      const relativePath = path.relative(root, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (!ignoredDirectories.has(entry.name)) {
          await walk(fullPath);
        }
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      const language = languages[ext];

      if (!language || ignoredFiles.has(entry.name)) continue;

      const fileStats = await stat(fullPath);
      if (fileStats.size > maxFileBytes) continue;

      const content = await readFile(fullPath, "utf8");
      chunks.push(...chunkFile(content, relativePath, language));
      filesSeen += 1;
    }
  }

  await walk(root);
  return chunks;
}

export async function chunkGitHubRepository(
  owner: string,
  name: string,
  token: string,
  onProgress?: (filesDone: number, filesTotal: number) => Promise<void>
): Promise<CodeChunkInput[]> {
  const { fetchGitHubRepoTree, fetchGitHubFileContent } = await import("@/lib/github");

  const tree = await fetchGitHubRepoTree(owner, name, token);
  const chunks: CodeChunkInput[] = [];

  const eligibleItems = tree.filter((item) => {
    const ext = "." + (item.path.split(".").pop() ?? "").toLowerCase();
    const language = languages[ext];
    if (!language) return false;

    const basename = item.path.split("/").pop() ?? "";
    if (ignoredFiles.has(basename)) return false;

    const pathParts = item.path.split("/");
    if (pathParts.some((part) => ignoredDirectories.has(part))) return false;

    if (item.size && item.size > maxFileBytes) return false;

    return true;
  }).slice(0, maxFiles);

  const CONCURRENCY = 10;
  await onProgress?.(0, eligibleItems.length);
  for (let i = 0; i < eligibleItems.length; i += CONCURRENCY) {
    const batch = eligibleItems.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const ext = "." + (item.path.split(".").pop() ?? "").toLowerCase();
        const language = languages[ext] ?? "typescript";
        const content = await fetchGitHubFileContent(owner, name, item.path, token);
        return chunkFile(content, item.path, language);
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        chunks.push(...result.value);
      }
    }
    await onProgress?.(Math.min(i + CONCURRENCY, eligibleItems.length), eligibleItems.length);
  }

  return chunks;
}
