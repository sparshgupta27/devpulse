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
  ".mts": "typescript",
  ".cts": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".vue": "vue",
  ".svelte": "svelte",
  ".py": "python",
  ".go": "go",
  ".java": "java",
  ".kt": "kotlin",
  ".scala": "scala",
  ".rs": "rust",
  ".rb": "ruby",
  ".php": "php",
  ".cs": "csharp",
  ".swift": "swift",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".hpp": "cpp",
  ".sql": "sql",
  ".sh": "shell",
  ".css": "css",
  ".scss": "css",
  ".prisma": "prisma",
  ".graphql": "graphql",
  ".yml": "yaml",
  ".yaml": "yaml",
  ".toml": "toml",
  ".md": "markdown",
  ".mdx": "markdown"
};

const namedFiles: Record<string, string> = {
  "package.json": "json",
  Dockerfile: "dockerfile",
  "Dockerfile.worker": "dockerfile",
  Makefile: "makefile"
};

const ignoredDirectories = new Set([
  ".git",
  ".next",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".cache",
  ".turbo",
  ".vercel",
  "vendor",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  ".idea",
  ".vscode"
]);
const ignoredFiles = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "Cargo.lock", "poetry.lock"]);
const maxFiles = 400;
const maxFileBytes = 150 * 1024;

const TARGET_LINES = 60;
const MAX_LINES = 90;
const LONG_SEGMENT_OVERLAP = 5;
const MIN_CHUNK_CHARS = 80;

const declarationPattern =
  /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:public\s+|private\s+|protected\s+|internal\s+)?(?:static\s+)?(?:function\*?|class|interface|type|enum|const|let|var|def|fn|func|struct|impl|trait|module|namespace|object|record|model|pub(?:\(crate\))?\s+(?:fn|struct|enum|trait|mod)|describe|it|test)\b/;
const symbolPattern =
  /(?:function\*?|class|interface|type|enum|const|let|var|def|fn|func|struct|trait|module|namespace|object|record|model)\s+([A-Za-z_$][\w$]*)/;
const leadingCommentPattern = /^\s*(?:\/\/|\/\*|\*|#(?!#)|@|"""|''')/;

export function languageForPath(filePath: string) {
  const basename = filePath.split("/").pop() ?? filePath;
  return namedFiles[basename] ?? languages[path.extname(basename).toLowerCase()];
}

function isIndexablePath(filePath: string) {
  const parts = filePath.split("/");
  const basename = parts[parts.length - 1];
  if (ignoredFiles.has(basename) || /\.min\.(js|css)$/.test(basename)) return false;
  if (parts.some((part) => ignoredDirectories.has(part))) return false;
  return Boolean(languageForPath(filePath));
}

function isBoundary(line: string, language: string) {
  if (language === "markdown") return /^#{1,3}\s/.test(line);
  return declarationPattern.test(line);
}

// Segment starts: top-level declarations (or markdown headings), pulled up over the comments/decorators attached to them.
function segmentStarts(lines: string[], language: string) {
  const starts = new Set<number>([0]);

  for (let index = 1; index < lines.length; index += 1) {
    if (!isBoundary(lines[index], language)) continue;

    let start = index;
    if (language !== "markdown") {
      while (start > 1 && leadingCommentPattern.test(lines[start - 1]) && !isBoundary(lines[start - 1], language)) {
        start -= 1;
      }
    }
    starts.add(start);
  }

  return [...starts].sort((a, b) => a - b);
}

function makeChunk(lines: string[], start: number, end: number, filePath: string, language: string): CodeChunkInput | null {
  const content = lines.slice(start, end).join("\n");
  if (content.trim().length < MIN_CHUNK_CHARS) return null;

  const functionName =
    language === "markdown"
      ? content.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim()
      : content.match(symbolPattern)?.[1];

  return { filePath, content, startLine: start + 1, endLine: end, language, functionName };
}

export function chunkFile(content: string, filePath: string, language: string): CodeChunkInput[] {
  const lines = content.split(/\r?\n/);
  const starts = segmentStarts(lines, language);
  const segments = starts.map((start, index) => ({ start, end: starts[index + 1] ?? lines.length }));
  const chunks: CodeChunkInput[] = [];

  let packStart = -1;
  let packEnd = -1;

  const flushPack = () => {
    if (packStart < 0) return;
    const chunk = makeChunk(lines, packStart, packEnd, filePath, language);
    if (chunk) chunks.push(chunk);
    packStart = -1;
  };

  for (const segment of segments) {
    const length = segment.end - segment.start;

    if (length > MAX_LINES) {
      flushPack();
      for (let start = segment.start; start < segment.end; start += TARGET_LINES - LONG_SEGMENT_OVERLAP) {
        const end = Math.min(start + TARGET_LINES, segment.end);
        const chunk = makeChunk(lines, start, end, filePath, language);
        if (chunk) chunks.push(chunk);
        if (end === segment.end) break;
      }
      continue;
    }

    if (packStart >= 0 && segment.end - packStart > TARGET_LINES) flushPack();
    if (packStart < 0) packStart = segment.start;
    packEnd = segment.end;
  }

  flushPack();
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
        if (!ignoredDirectories.has(entry.name)) await walk(fullPath);
        continue;
      }

      if (!isIndexablePath(relativePath)) continue;

      const fileStats = await stat(fullPath);
      if (fileStats.size > maxFileBytes) continue;

      const content = await readFile(fullPath, "utf8");
      chunks.push(...chunkFile(content, relativePath, languageForPath(relativePath)!));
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

  const eligibleItems = tree
    .filter((item) => isIndexablePath(item.path) && !(item.size && item.size > maxFileBytes))
    .slice(0, maxFiles);

  const CONCURRENCY = 10;
  await onProgress?.(0, eligibleItems.length);

  for (let i = 0; i < eligibleItems.length; i += CONCURRENCY) {
    const batch = eligibleItems.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const content = await fetchGitHubFileContent(owner, name, item.path, token);
        return chunkFile(content, item.path, languageForPath(item.path)!);
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") chunks.push(...result.value);
    }
    await onProgress?.(Math.min(i + CONCURRENCY, eligibleItems.length), eligibleItems.length);
  }

  return chunks;
}
