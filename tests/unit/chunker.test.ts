import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chunkRepository } from "@/lib/chunker";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "devpulse-chunker-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function longEnoughBody(marker: string, lines: number) {
  return Array.from({ length: lines }, (_, i) => `${marker} line ${i} padded to exceed the minimum chunk length`).join(
    "\n"
  );
}

describe("chunkRepository", () => {
  it("chunks a supported source file and tags it with the right language", async () => {
    await writeFile(path.join(root, "example.ts"), `export function hello() {\n${longEnoughBody("body", 5)}\n}`);

    const chunks = await chunkRepository(root);

    expect(chunks).toHaveLength(1);
    expect(chunks[0].filePath).toBe("example.ts");
    expect(chunks[0].language).toBe("typescript");
  });

  it("extracts the function/class/const name declared in a chunk", async () => {
    await writeFile(
      path.join(root, "example.ts"),
      `export function computeTotal(a, b) {\n${longEnoughBody("body", 5)}\n}`
    );

    const chunks = await chunkRepository(root);

    expect(chunks[0].functionName).toBe("computeTotal");
  });

  it("packs many small declarations into chunks of at most ~60 lines without overlap", async () => {
    const lines = Array.from({ length: 130 }, (_, i) => `const line${i} = ${i}; // padding to avoid trim filtering`);
    await writeFile(path.join(root, "big.ts"), lines.join("\n"));

    const chunks = await chunkRepository(root);

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine])).toEqual([
      [1, 60],
      [61, 120],
      [121, 130]
    ]);
  });

  it("skips chunks that are mostly whitespace / too short to be useful", async () => {
    await writeFile(path.join(root, "tiny.ts"), "\n\n\n");

    const chunks = await chunkRepository(root);

    expect(chunks).toHaveLength(0);
  });

  it("ignores node_modules, .git, and other build/dependency directories", async () => {
    await mkdir(path.join(root, "node_modules", "some-pkg"), { recursive: true });
    await writeFile(path.join(root, "node_modules", "some-pkg", "index.ts"), longEnoughBody("dep", 5));
    await mkdir(path.join(root, ".git"), { recursive: true });
    await writeFile(path.join(root, ".git", "config.ts"), longEnoughBody("git", 5));
    await writeFile(path.join(root, "real.ts"), longEnoughBody("real", 5));

    const chunks = await chunkRepository(root);

    expect(chunks.map((c) => c.filePath)).toEqual(["real.ts"]);
  });

  it("skips lockfiles even though they'd otherwise be unrecognized/ignored anyway", async () => {
    await writeFile(path.join(root, "package-lock.json"), JSON.stringify({ big: longEnoughBody("lock", 20) }));
    await writeFile(path.join(root, "app.ts"), longEnoughBody("app", 5));

    const chunks = await chunkRepository(root);

    expect(chunks.map((c) => c.filePath)).toEqual(["app.ts"]);
  });

  it("skips files with unrecognized extensions", async () => {
    await writeFile(path.join(root, "image.png"), Buffer.from([0, 1, 2, 3]));
    await writeFile(path.join(root, "app.ts"), longEnoughBody("app", 5));

    const chunks = await chunkRepository(root);

    expect(chunks.map((c) => c.filePath)).toEqual(["app.ts"]);
  });

  it("starts a new chunk at a declaration instead of cutting a function in half", async () => {
    const first = `export function first() {\n${longEnoughBody("first", 40)}\n}`;
    const second = `export function second() {\n${longEnoughBody("second", 40)}\n}`;
    await writeFile(path.join(root, "two.ts"), `${first}\n\n${second}`);

    const chunks = await chunkRepository(root);

    expect(chunks).toHaveLength(2);
    expect(chunks[0].functionName).toBe("first");
    expect(chunks[1].functionName).toBe("second");
    expect(chunks[1].content.startsWith("export function second")).toBe(true);
  });

  it("keeps a declaration's leading comment in the same chunk as the declaration", async () => {
    const first = `export function first() {\n${longEnoughBody("first", 40)}\n}`;
    const second = `// Explains second\nexport function second() {\n${longEnoughBody("second", 40)}\n}`;
    await writeFile(path.join(root, "two.ts"), `${first}\n${second}`);

    const chunks = await chunkRepository(root);

    expect(chunks[1].content.startsWith("// Explains second")).toBe(true);
  });

  it("splits an oversized declaration into overlapping windows", async () => {
    await writeFile(path.join(root, "long.ts"), `export function huge() {\n${longEnoughBody("huge", 150)}\n}`);

    const chunks = await chunkRepository(root);

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[1].startLine).toBe(56);
    expect(chunks.every((chunk) => chunk.endLine - chunk.startLine < 60)).toBe(true);
  });

  it("indexes markdown and splits it at headings", async () => {
    const section = (title: string) => `## ${title}\n${longEnoughBody(title, 40)}`;
    await writeFile(path.join(root, "README.md"), `${section("Setup")}\n${section("Deploy")}`);

    const chunks = await chunkRepository(root);

    expect(chunks.map((chunk) => [chunk.language, chunk.functionName])).toEqual([
      ["markdown", "Setup"],
      ["markdown", "Deploy"]
    ]);
  });

  it("skips minified bundles and vendored directories", async () => {
    await writeFile(path.join(root, "app.min.js"), longEnoughBody("min", 5));
    await mkdir(path.join(root, "vendor"), { recursive: true });
    await writeFile(path.join(root, "vendor", "lib.js"), longEnoughBody("vendor", 5));
    await writeFile(path.join(root, "app.js"), longEnoughBody("app", 5));

    const chunks = await chunkRepository(root);

    expect(chunks.map((chunk) => chunk.filePath)).toEqual(["app.js"]);
  });

  it("produces repo-relative, forward-slash paths regardless of OS path separators", async () => {
    await mkdir(path.join(root, "nested", "deeper"), { recursive: true });
    await writeFile(path.join(root, "nested", "deeper", "file.ts"), longEnoughBody("nested", 5));

    const chunks = await chunkRepository(root);

    expect(chunks[0].filePath).toBe("nested/deeper/file.ts");
  });
});
