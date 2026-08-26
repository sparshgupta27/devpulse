import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { createClient } from "redis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Boots the real production build (npm run build must have been run already)
 * against a disposable test Postgres+Redis and drives it over real HTTP.
 * This exercises the actual Next.js request pipeline (including next/headers
 * session handling, which can't be invoked by importing route modules
 * directly outside of a request context) rather than mocking it away.
 *
 * Requires: a Postgres reachable at TEST_DATABASE_URL (pgvector extension
 * enabled, migrations applied) and a Redis reachable at TEST_REDIS_URL.
 * See TESTING.md for how this session's Docker containers were provisioned.
 */

const TEST_PORT = Number(process.env.TEST_PORT ?? 3211);
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const projectRoot = path.resolve(__dirname, "../..");

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://devpulse:devpulse@127.0.0.1:55434/devpulse_test?schema=public";
const REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6381";

const serverEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(TEST_PORT),
  DATABASE_URL,
  REDIS_URL,
  NEXTAUTH_SECRET: "integration-test-secret",
  NEXTAUTH_URL: BASE_URL,
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  GITHUB_WEBHOOK_SECRET: "integration-test-webhook-secret",
  // Deliberately unset - the "Codebase Q&A degrades gracefully" tests below
  // assert the 503 contract instead of depending on live Gemini/Groq calls.
  GEMINI_API_KEY: "",
  GROQ_API_KEY: ""
};

let server: ChildProcessWithoutNullStreams | undefined;
let demoRepoId = "";

async function waitForServer(timeoutMs: number) {
  const start = Date.now();
  let lastError: unknown;

  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(`${BASE_URL}/api/health/db`);
      if (response.status === 200 || response.status === 503) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Server on ${BASE_URL} did not become ready in time: ${lastError}`);
}

function killServerTree() {
  if (!server?.pid) return;

  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/F", "/T", "/PID", String(server.pid)]);
    } catch {
      // Already exited.
    }
  } else {
    try {
      process.kill(-server.pid, "SIGKILL");
    } catch {
      server.kill("SIGKILL");
    }
  }
}

beforeAll(async () => {
  execFileSync(process.execPath, [path.join(projectRoot, "scripts", "seed-demo.js")], {
    cwd: projectRoot,
    env: serverEnv,
    stdio: "inherit"
  });

  const nextBin = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "start", "-p", String(TEST_PORT)], {
    cwd: projectRoot,
    env: serverEnv,
    detached: process.platform !== "win32"
  });

  await waitForServer(60000);

  const connectedResponse = await fetch(`${BASE_URL}/api/github/repos/connected`);
  const connected = (await connectedResponse.json()) as { repos: Array<{ id: string; fullName: string }> };
  demoRepoId = connected.repos.find((repo) => repo.fullName === "demo-team/checkout-service")?.id ?? "";

  if (!demoRepoId) {
    throw new Error("Demo repo was not found after seeding - seed-demo.js may have changed.");
  }

  // The demo repo's seeded FileChange rows use fake paths ("src/checkout.ts" etc.)
  // that intentionally don't match this project's real source tree (which is what
  // the demo repo's graph walks locally). To actually exercise the churn/owner
  // enrichment in app/api/codebase/graph/route.ts, seed one FileChange row against
  // a real path from this project so there's something for it to match.
  const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
  await prisma.fileChange.upsert({
    where: { repoId_path_commitSha: { repoId: demoRepoId, path: "lib/session.ts", commitSha: "enrichment-test-sha" } },
    create: {
      repoId: demoRepoId,
      path: "lib/session.ts",
      authorLogin: "test-author",
      commitSha: "enrichment-test-sha",
      changedAt: new Date(),
      additions: 5,
      deletions: 1
    },
    update: {}
  });
  await prisma.$disconnect();

  // The graph route caches results in Redis for 30 minutes; flush so this run
  // sees the FileChange row just seeded above instead of a stale cached graph
  // from an earlier test run against this same disposable Redis instance.
  const redis = createClient({ url: REDIS_URL });
  await redis.connect();
  await redis.flushAll();
  await redis.quit();
}, 90000);

afterAll(() => {
  killServerTree();
});

describe("GET /api/health/db", () => {
  it("reports the database as connected", async () => {
    const response = await fetch(`${BASE_URL}/api/health/db`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok", database: "connected" });
  });
});

describe("GET /api/github/repos/connected", () => {
  it("lists demo repos even for an unauthenticated request", async () => {
    const response = await fetch(`${BASE_URL}/api/github/repos/connected`);
    const body = (await response.json()) as { repos: Array<{ fullName: string }> };

    expect(response.status).toBe(200);
    expect(body.repos.map((r) => r.fullName)).toEqual(
      expect.arrayContaining(["demo-team/checkout-service", "demo-team/api-gateway", "demo-team/dashboard-ui"])
    );
  });
});

describe("GET /", () => {
  it("renders the repo picker home page, not a specific repo's workspace", async () => {
    const response = await fetch(`${BASE_URL}/`);
    expect(response.status).toBe(200);

    const html = await response.text();
    expect(html).toContain("DevPulse");
    expect(html).toContain("Your repositories");
  });
});

describe("GET /repo/:repoId", () => {
  it("renders the workspace shell for the seeded demo repo", async () => {
    const response = await fetch(`${BASE_URL}/repo/${demoRepoId}`);
    expect(response.status).toBe(200);

    const html = await response.text();
    expect(html).toContain("demo-team/checkout-service");
    expect(html).toContain("Code Chat");
    expect(html).toContain("Insights");
    expect(html).toContain("Structure Graph");
  });

  it("404s for a repo id that doesn't exist", async () => {
    const response = await fetch(`${BASE_URL}/repo/does-not-exist`);
    expect(response.status).toBe(404);
  });
});

describe("GET /api/insights/:repoId/:question", () => {
  it("computes a real verdict for 'this-week' from the seeded demo PRs (not the no-repo-selected state)", async () => {
    const response = await fetch(`${BASE_URL}/api/insights/${demoRepoId}/this-week?windowDays=30`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as { verdict: string; meta: { sampleSize: number } };
    expect(body.verdict).toMatch(/PR/);
    expect(body.meta.sampleSize).toBeGreaterThan(0);
  });

  it("computes a real verdict for 'single-owner-files' from the seeded demo file changes", async () => {
    const response = await fetch(`${BASE_URL}/api/insights/${demoRepoId}/single-owner-files?windowDays=30`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as { verdict: string; meta: { sampleSize: number } };
    expect(body.verdict).toMatch(/%/);
    expect(body.meta.sampleSize).toBeGreaterThan(0);
  });

  it("returns 404 for an unknown question key", async () => {
    const response = await fetch(`${BASE_URL}/api/insights/${demoRepoId}/not-a-real-question`);
    expect(response.status).toBe(404);
  });

  it("returns 404 for a repo the caller can't access", async () => {
    const response = await fetch(`${BASE_URL}/api/insights/does-not-exist/this-week`);
    expect(response.status).toBe(404);
  });
});

describe("GET /api/codebase/graph", () => {
  it("returns 404 when no repository is selected", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/graph?repoId=all`);
    expect(response.status).toBe(404);
  });

  it("builds a real import graph for a demo repo by walking this project's own source", async () => {
    // Demo repos resolve to a local filesystem walk of process.cwd() (this
    // project itself) rather than a GitHub fetch - see app/api/codebase/graph/route.ts.
    // This doubles as a regression test for the tsconfig "@/*" alias-resolution
    // bug: without it, this graph comes back with near-zero edges.
    const response = await fetch(`${BASE_URL}/api/codebase/graph?repoId=${demoRepoId}`);
    const body = (await response.json()) as {
      nodes: Array<{ id: string }>;
      edges: Array<{ source: string; target: string }>;
    };

    expect(response.status).toBe(200);
    expect(body.nodes.length).toBeGreaterThan(10);
    expect(body.edges.length).toBeGreaterThan(10);

    const pageNode = body.nodes.find((n) => n.id === "app/page.tsx");
    expect(pageNode).toBeDefined();

    const resolvedAliasImport = body.edges.some(
      (edge) => edge.source === "app/page.tsx" && edge.target.startsWith("components/")
    );
    expect(resolvedAliasImport).toBe(true);
  });

  it("attaches churn and top-contributor signals from real FileChange rows onto matching nodes", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/graph?repoId=${demoRepoId}`);
    const body = (await response.json()) as {
      nodes: Array<{ id: string; churn: number; topContributor: string | null }>;
    };

    const sessionNode = body.nodes.find((n) => n.id === "lib/session.ts");
    expect(sessionNode).toEqual(
      expect.objectContaining({ id: "lib/session.ts", churn: 1, topContributor: "test-author" })
    );

    // A node with no matching FileChange history degrades gracefully rather
    // than being omitted or crashing the response.
    const untouchedNode = body.nodes.find((n) => n.id === "app/page.tsx");
    expect(untouchedNode).toEqual(expect.objectContaining({ churn: 0, topContributor: null }));
  });
});

describe("POST /api/codebase/index", () => {
  it("returns 404 for a repo id that doesn't exist", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/index`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repoId: "does-not-exist" })
    });

    expect(response.status).toBe(404);
  });

  it("degrades gracefully with a clean 503 when GEMINI_API_KEY is not configured (indexing needs it too)", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/index`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repoId: demoRepoId })
    });
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toMatch(/GEMINI_API_KEY/);
  });

  it("reports index status for the repo", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/index?repoId=${demoRepoId}`);
    const body = (await response.json()) as { status: string; chunks: number };

    expect(response.status).toBe(200);
    expect(["pending", "in_progress", "complete", "failed"]).toContain(body.status);
  });
});

describe("POST /api/codebase/search (Codebase Q&A)", () => {
  it("degrades gracefully with a clean 503 when GEMINI_API_KEY is not configured", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "Where is authentication handled?", repoId: demoRepoId })
    });
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toMatch(/GEMINI_API_KEY/);
  });

  it("rejects a too-short query with a 400 before touching the LLM", async () => {
    const response = await fetch(`${BASE_URL}/api/codebase/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "hi", repoId: demoRepoId })
    });

    expect(response.status).toBe(400);
  });
});

describe("GitHub webhook signature enforcement", () => {
  it("rejects a webhook delivery with an invalid signature", async () => {
    const response = await fetch(`${BASE_URL}/api/github/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": "sha256=not-a-real-signature",
        "X-GitHub-Event": "push"
      },
      body: JSON.stringify({ fake: "payload" })
    });

    expect(response.status).toBe(401);
  });
});
