import { describe, expect, it } from "vitest";
import { aggregateByFolder, buildDependencyGraph, parsePathAliases } from "@/lib/depgraph";

describe("parsePathAliases", () => {
  it("parses a standard tsconfig @/* alias", () => {
    const tsconfig = JSON.stringify({
      compilerOptions: { paths: { "@/*": ["./*"] } }
    });

    expect(parsePathAliases(tsconfig)).toEqual([{ prefix: "@/", target: "" }]);
  });

  it("parses a nested-target alias", () => {
    const tsconfig = JSON.stringify({
      compilerOptions: { paths: { "@components/*": ["components/*"] } }
    });

    expect(parsePathAliases(tsconfig)).toEqual([{ prefix: "@components/", target: "components" }]);
  });

  it("does not corrupt JSON when path values themselves contain '/*' substrings", () => {
    // Regression: DevPulse's own tsconfig.json has "@/*": ["./*"] AND "**/*.ts" in
    // "include" - a naive /\/\*...\*\// comment stripper treats "@/*" as opening a
    // block comment and eats everything up to the first "*/" it finds later in the
    // file (inside "**/*.ts"), silently returning zero aliases instead of parsing.
    const tsconfig = `{
      "compilerOptions": {
        "paths": { "@/*": ["./*"] }
      },
      "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"]
    }`;

    expect(parsePathAliases(tsconfig)).toEqual([{ prefix: "@/", target: "" }]);
  });

  it("strips real // and /* */ comments (JSONC tsconfig)", () => {
    const tsconfig = `{
      // line comment
      "compilerOptions": {
        /* block comment */
        "paths": { "@/*": ["./*"] },
      },
    }`;

    expect(parsePathAliases(tsconfig)).toEqual([{ prefix: "@/", target: "" }]);
  });

  it("ignores multi-target and non-wildcard path entries", () => {
    const tsconfig = JSON.stringify({
      compilerOptions: {
        paths: {
          "@/*": ["./*", "./fallback/*"],
          "exact-match": ["./exact.ts"]
        }
      }
    });

    // First entry has 2 targets but we only look at targets[0], which does end in "/*"
    expect(parsePathAliases(tsconfig)).toEqual([{ prefix: "@/", target: "" }]);
  });

  it("returns an empty array for invalid JSON", () => {
    expect(parsePathAliases("{ not valid json")).toEqual([]);
  });

  it("returns an empty array when compilerOptions.paths is absent", () => {
    expect(parsePathAliases(JSON.stringify({ compilerOptions: {} }))).toEqual([]);
  });
});

describe("buildDependencyGraph", () => {
  const allPaths = [
    "app/page.tsx",
    "lib/prisma.ts",
    "lib/session.ts",
    "lib/utils/index.ts",
    "components/button.tsx"
  ];

  it("resolves relative imports to real files", () => {
    const files = [
      { path: "app/page.tsx", content: `import { prisma } from "../lib/prisma";` }
    ];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toEqual([{ source: "app/page.tsx", target: "lib/prisma.ts", circular: false }]);
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(["app/page.tsx", "lib/prisma.ts"]);
  });

  it("resolves tsconfig path aliases (regression: @/ imports were previously dropped)", () => {
    const files = [
      {
        path: "app/page.tsx",
        content: `import { prisma } from "@/lib/prisma";\nimport { getSessionUserId } from "@/lib/session";`
      }
    ];
    const aliases = [{ prefix: "@/", target: "" }];

    const graph = buildDependencyGraph(allPaths, files, false, aliases);

    expect(graph.edges).toEqual(
      expect.arrayContaining([
        { source: "app/page.tsx", target: "lib/prisma.ts", circular: false },
        { source: "app/page.tsx", target: "lib/session.ts", circular: false }
      ])
    );
    expect(graph.edges).toHaveLength(2);
  });

  it("resolves a directory import to its index file", () => {
    const files = [{ path: "app/page.tsx", content: `import { helper } from "../lib/utils";` }];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toEqual([{ source: "app/page.tsx", target: "lib/utils/index.ts", circular: false }]);
  });

  it("ignores bare package specifiers (external deps aren't graphed)", () => {
    const files = [{ path: "app/page.tsx", content: `import { z } from "zod";\nimport React from "react";` }];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toEqual([]);
    expect(graph.nodes).toEqual([{ id: "app/page.tsx", label: "page.tsx", folder: "app", language: "typescript" }]);
  });

  it("drops unresolvable relative imports without throwing", () => {
    const files = [{ path: "app/page.tsx", content: `import { x } from "./does-not-exist";` }];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toEqual([]);
  });

  it("never creates a self-referencing edge", () => {
    const files = [{ path: "lib/utils/index.ts", content: `import { x } from "./index";` }];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toEqual([]);
  });

  it("dedupes repeated imports of the same target into a single edge", () => {
    const files = [
      {
        path: "app/page.tsx",
        content: `import { prisma } from "../lib/prisma";\nimport type { PrismaClient } from "../lib/prisma";`
      }
    ];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.edges).toHaveLength(1);
  });

  it("only creates nodes for parseable JS/TS files, skipping other extensions", () => {
    const files = [
      { path: "app/page.tsx", content: "" },
      { path: "README.md", content: "# hi" }
    ];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.nodes.map((n) => n.id)).toEqual(["app/page.tsx"]);
  });

  it("extracts specifiers from require(), dynamic import(), and bare side-effect imports", () => {
    const files = [
      {
        path: "app/page.tsx",
        content: [
          `const { prisma } = require("../lib/prisma");`,
          `const session = await import("../lib/session");`,
          `import "../lib/prisma";`
        ].join("\n")
      }
    ];

    const graph = buildDependencyGraph(allPaths, files, false);
    const targets = graph.edges.map((e) => e.target).sort();

    expect(targets).toEqual(["lib/prisma.ts", "lib/session.ts"]);
  });

  it("labels nodes with their basename and top-level folder", () => {
    const files = [{ path: "components/button.tsx", content: "" }];

    const graph = buildDependencyGraph(allPaths, files, false);

    expect(graph.nodes).toEqual([
      { id: "components/button.tsx", label: "button.tsx", folder: "components", language: "typescript" }
    ]);
  });

  it("assigns 'root' as the folder for top-level files", () => {
    const files = [{ path: "index.ts", content: "" }];

    const graph = buildDependencyGraph(["index.ts"], files, false);

    expect(graph.nodes[0].folder).toBe("root");
  });

  it("passes the truncated flag through unchanged", () => {
    const graph = buildDependencyGraph(allPaths, [], true);
    expect(graph.truncated).toBe(true);
  });

  it("marks both sides of a direct two-file import cycle as circular", () => {
    const files = [
      { path: "lib/a.ts", content: `import { b } from "./b";` },
      { path: "lib/b.ts", content: `import { a } from "./a";` }
    ];

    const graph = buildDependencyGraph(["lib/a.ts", "lib/b.ts"], files, false);

    expect(graph.edges).toEqual(
      expect.arrayContaining([
        { source: "lib/a.ts", target: "lib/b.ts", circular: true },
        { source: "lib/b.ts", target: "lib/a.ts", circular: true }
      ])
    );
  });

  it("marks every edge in a longer cycle (A -> B -> C -> A), not just the closing edge", () => {
    const files = [
      { path: "lib/a.ts", content: `import { b } from "./b";` },
      { path: "lib/b.ts", content: `import { c } from "./c";` },
      { path: "lib/c.ts", content: `import { a } from "./a";` }
    ];
    const paths = ["lib/a.ts", "lib/b.ts", "lib/c.ts"];

    const graph = buildDependencyGraph(paths, files, false);

    expect(graph.edges.every((edge) => edge.circular)).toBe(true);
    expect(graph.edges).toHaveLength(3);
  });

  it("does not flag a normal (acyclic) chain as circular", () => {
    const files = [
      { path: "lib/a.ts", content: `import { b } from "./b";` },
      { path: "lib/b.ts", content: `import { c } from "./c";` }
    ];
    const paths = ["lib/a.ts", "lib/b.ts", "lib/c.ts"];

    const graph = buildDependencyGraph(paths, files, false);

    expect(graph.edges.every((edge) => !edge.circular)).toBe(true);
  });

  it("does not flag an edge into a cycle from outside it as circular", () => {
    // entry.ts -> a.ts <-> b.ts (a/b cycle with each other, but entry->a is not part of the cycle)
    const files = [
      { path: "entry.ts", content: `import { a } from "./a";` },
      { path: "a.ts", content: `import { b } from "./b";` },
      { path: "b.ts", content: `import { a } from "./a";` }
    ];
    const paths = ["entry.ts", "a.ts", "b.ts"];

    const graph = buildDependencyGraph(paths, files, false);

    const entryEdge = graph.edges.find((e) => e.source === "entry.ts");
    const cycleEdge = graph.edges.find((e) => e.source === "a.ts" && e.target === "b.ts");

    expect(entryEdge?.circular).toBe(false);
    expect(cycleEdge?.circular).toBe(true);
  });
});

describe("aggregateByFolder", () => {
  const nodes = [
    { id: "app/page.tsx", folder: "app" },
    { id: "lib/prisma.ts", folder: "lib" },
    { id: "lib/session.ts", folder: "lib" },
    { id: "components/button.tsx", folder: "components" }
  ];
  const edges = [
    { source: "app/page.tsx", target: "lib/prisma.ts", circular: false },
    { source: "app/page.tsx", target: "lib/session.ts", circular: false },
    { source: "lib/session.ts", target: "lib/prisma.ts", circular: false },
    { source: "app/page.tsx", target: "components/button.tsx", circular: false }
  ];

  it("collapses every folder to a single node when nothing is expanded", () => {
    const result = aggregateByFolder(nodes, edges, new Set());

    expect(result.nodes).toEqual(
      expect.arrayContaining([
        { kind: "folder", id: "app", fileCount: 1 },
        { kind: "folder", id: "lib", fileCount: 2 },
        { kind: "folder", id: "components", fileCount: 1 }
      ])
    );
    expect(result.nodes).toHaveLength(3);
  });

  it("merges multiple underlying edges between two collapsed folders into one, summing weight", () => {
    // app/page.tsx -> lib/prisma.ts AND app/page.tsx -> lib/session.ts both collapse to app -> lib
    const result = aggregateByFolder(nodes, edges, new Set());

    const appToLib = result.edges.find((e) => e.source === "app" && e.target === "lib");
    expect(appToLib?.weight).toBe(2);
  });

  it("drops edges that become internal to a single collapsed folder", () => {
    // lib/session.ts -> lib/prisma.ts is internal to "lib" once lib is collapsed
    const result = aggregateByFolder(nodes, edges, new Set());

    const selfEdge = result.edges.find((e) => e.source === "lib" && e.target === "lib");
    expect(selfEdge).toBeUndefined();
  });

  it("shows individual files (not a folder blob) for an expanded folder", () => {
    const result = aggregateByFolder(nodes, edges, new Set(["lib"]));

    expect(result.nodes).toEqual(
      expect.arrayContaining([
        { kind: "folder", id: "app", fileCount: 1 },
        { kind: "file", id: "lib/prisma.ts", folder: "lib", file: nodes[1] },
        { kind: "file", id: "lib/session.ts", folder: "lib", file: nodes[2] },
        { kind: "folder", id: "components", fileCount: 1 }
      ])
    );
  });

  it("keeps the internal edge visible once its folder is expanded", () => {
    const result = aggregateByFolder(nodes, edges, new Set(["lib"]));

    const internalEdge = result.edges.find((e) => e.source === "lib/session.ts" && e.target === "lib/prisma.ts");
    expect(internalEdge).toEqual({ source: "lib/session.ts", target: "lib/prisma.ts", circular: false, weight: 1 });
  });

  it("routes an edge from an expanded file to a still-collapsed folder correctly", () => {
    const result = aggregateByFolder(nodes, edges, new Set(["app"]));

    const edge = result.edges.find((e) => e.source === "app/page.tsx" && e.target === "lib");
    expect(edge?.weight).toBe(2);
  });

  it("propagates the circular flag through folder collapsing (OR across merged edges)", () => {
    const cyclicNodes = [
      { id: "a.ts", folder: "root" },
      { id: "b.ts", folder: "root" }
    ];
    const cyclicEdges = [
      { source: "a.ts", target: "b.ts", circular: true },
      { source: "b.ts", target: "a.ts", circular: true }
    ];

    // Both files are in the same folder, so both edges become internal and vanish -
    // expand the folder to confirm the flag survives passthrough.
    const result = aggregateByFolder(cyclicNodes, cyclicEdges, new Set(["root"]));

    expect(result.edges.every((e) => e.circular)).toBe(true);
    expect(result.edges).toHaveLength(2);
  });
});
