import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export type TreeNode = {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: TreeNode[];
};

async function getAccessibleRepo(userId: string | null, requestedRepoId?: string | null) {
  const where = userId
    ? {
        OR: [
          { members: { some: { userId } } },
          { githubId: { startsWith: "demo-repo-" } }
        ]
      }
    : { githubId: { startsWith: "demo-repo-" } };

  if (requestedRepoId && requestedRepoId !== "all") {
    return prisma.repo.findFirst({
      where: { ...where, id: requestedRepoId },
      select: { id: true }
    });
  }

  return null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const repoId = url.searchParams.get("repoId");
  const userId = getSessionUserId();

  if (!repoId || repoId === "all") {
    return NextResponse.json({ error: "Please select a specific repository." }, { status: 400 });
  }

  const accessibleRepo = await getAccessibleRepo(userId, repoId);
  if (!accessibleRepo) {
    return NextResponse.json({ error: "Repository not found or unauthorized." }, { status: 404 });
  }

  const chunks = await prisma.codeChunk.findMany({
    where: { repoId: accessibleRepo.id },
    select: { filePath: true },
    distinct: ["filePath"]
  });

  const root: TreeNode = { name: "root", path: "", type: "directory", children: [] };

  for (const { filePath } of chunks) {
    const parts = filePath.split("/");
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const currentPath = parts.slice(0, i + 1).join("/");

      if (!current.children) current.children = [];
      let next = current.children.find((c) => c.name === part);

      if (!next) {
        next = {
          name: part,
          path: currentPath,
          type: isFile ? "file" : "directory",
          ...(isFile ? {} : { children: [] })
        };
        current.children.push(next);
      }
      current = next;
    }
  }

  return NextResponse.json({ tree: root.children ?? [] });
}
