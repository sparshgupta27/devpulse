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
const maxFiles = 1500;
const maxFileBytes = 200 * 1024;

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

  async function walk(directory: string) {
    if (filesSeen >= maxFiles) return;
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      if (filesSeen >= maxFiles) break;
      if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;

      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }

      const language = languages[path.extname(entry.name).toLowerCase()];
      if (!language || ignoredFiles.has(entry.name)) continue;

      try {
        const fileStats = await stat(fullPath);
        if (!fileStats.isFile() || fileStats.size > maxFileBytes) continue;
        const content = await readFile(fullPath, "utf8");
        const relativePath = path.relative(root, fullPath).replace(/\\/g, "/");
        chunks.push(...chunkFile(content, relativePath, language));
        filesSeen += 1;
      } catch {
        // Ignore files that disappear or cannot be decoded while indexing.
      }
    }
  }

  await walk(root);
  return chunks;
}
