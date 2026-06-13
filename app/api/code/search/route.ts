import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile } from "node:fs/promises";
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

async function collectFiles(directory: string, root: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        if (ignoredDirectories.has(entry.name)) {
          return [];
        }

        return collectFiles(fullPath, root);
      }

      if (ignoredFiles.has(entry.name) || !searchableExtensions.has(path.extname(entry.name))) {
        return [];
      }

      return [path.relative(root, fullPath).replace(/\\/g, "/")];
    })
  );

  return files.flat();
}

export async function GET(request: NextRequest) {
  const userId = getSessionUserId();

  if (!userId) {
    return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  }

  const query = request.nextUrl.searchParams.get("q")?.trim().toLowerCase();

  if (!query) {
    return NextResponse.json({ results: [] });
  }

  const root = process.cwd();
  const files = await collectFiles(root, root);
  const results: SearchResult[] = [];

  for (const file of files) {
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
  }

  return NextResponse.json({
    results: results.slice(0, 12)
  });
}
