import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { getSessionUserId } from "@/lib/session";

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
  if (!userId) {
    return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
  }

  const rawQuery = request.nextUrl.searchParams.get("q")?.trim();
  const query = rawQuery?.toLowerCase() ?? "";

  // Avoid expensive searches on tiny queries
  if (!query || query.length < 3) {
    return NextResponse.json({ results: [] });
  }

  const root = process.cwd();
  const files = await collectFiles(root, root, { count: 0 });
  const results: SearchResult[] = [];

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
    } catch (e) {
      // Skip unreadable files
      continue;
    }

    if (results.length >= 200) break; // hard cap on collected matches
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}
