"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type SessionResponse = {
  authenticated: boolean;
  user: {
    name: string | null;
    email: string;
    githubLogin: string | null;
    githubAvatarUrl: string | null;
  } | null;
};

type Repo = {
  githubId: string;
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
};

type GitHubConfigResponse = {
  configured: boolean;
  callbackUrl: string;
};

export function RepoConnector() {
  const router = useRouter();
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [githubConfig, setGithubConfig] = useState<GitHubConfigResponse | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState("");
  const [connectedGithubIds, setConnectedGithubIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState("Checking GitHub connection...");
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [isConnectingRepo, setIsConnectingRepo] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState<{
    status: string;
    fileChanges: number;
    pullRequests: number;
  } | null>(null);

  useEffect(() => {
    async function loadInitialState() {
      const [sessionResponse, configResponse] = await Promise.all([
        fetch("/api/auth/session"),
        fetch("/api/config/github")
      ]);
      const sessionData = (await sessionResponse.json()) as SessionResponse;
      const configData = (await configResponse.json()) as GitHubConfigResponse;

      setSession(sessionData);
      setGithubConfig(configData);
      setStatus(
        sessionData.authenticated
          ? "GitHub connected"
          : configData.configured
            ? "Sign in to load repositories"
            : "Add GitHub OAuth credentials to .env"
      );
    }

    loadInitialState().catch(() => {
      setStatus("Could not check GitHub connection");
    });
  }, []);

  async function loadRepos() {
    setIsLoadingRepos(true);
    setStatus("Loading repositories...");

    try {
      const [repoResponse, connectedResponse] = await Promise.all([
        fetch("/api/github/repos"),
        fetch("/api/github/repos/connected")
      ]);

      if (!repoResponse.ok) {
        throw new Error("Repo load failed");
      }

      const data = (await repoResponse.json()) as { repos: Repo[] };
      setRepos(data.repos);
      setSelectedRepoId(data.repos[0]?.githubId ?? "");

      if (connectedResponse.ok) {
        const connectedData = (await connectedResponse.json()) as { repos: Array<{ id: string; fullName: string }> };
        const connectedNames = new Set(connectedData.repos.map((r) => r.fullName));
        // Match connected repos by fullName since the connected API uses internal IDs
        const connectedIds = new Set(
          data.repos.filter((r) => connectedNames.has(r.fullName)).map((r) => r.githubId)
        );
        setConnectedGithubIds(connectedIds);
      }

      setStatus(data.repos.length ? "Choose a repository to connect" : "No repositories found");
    } catch {
      setStatus("Could not load GitHub repositories");
    } finally {
      setIsLoadingRepos(false);
    }
  }

  async function connectRepo() {
    const repo = repos.find((candidate) => candidate.githubId === selectedRepoId);

    if (!repo) {
      setStatus("Choose a repository first");
      return;
    }

    setIsConnectingRepo(true);
    setStatus(`Connecting ${repo.fullName}...`);

    try {
      const response = await fetch("/api/github/repos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(repo)
      });

      if (!response.ok) {
        throw new Error("Repo connect failed");
      }

      const data = (await response.json()) as {
        repo: { id: string };
        webhookInstalled: boolean;
        webhookError: string | null;
      };
      setBackfillStatus({ status: "in_progress", fileChanges: 0, pullRequests: 0 });
      setStatus(
        data.webhookInstalled
          ? `${repo.fullName} connected. Importing history...`
          : `${repo.fullName} connected. Importing history; webhook needs attention.`
      );

      const poll = window.setInterval(async () => {
        try {
          const statusResponse = await fetch(`/api/github/repos/${data.repo.id}/status`, {
            cache: "no-store"
          });
          if (!statusResponse.ok) return;
          const nextStatus = (await statusResponse.json()) as {
            status: string;
            fileChanges: number;
            pullRequests: number;
          };
          setBackfillStatus(nextStatus);

          if (nextStatus.status === "complete" || nextStatus.status === "failed") {
            window.clearInterval(poll);
            setIsConnectingRepo(false);
            setStatus(
              nextStatus.status === "complete"
                ? `${repo.fullName} imported: ${nextStatus.pullRequests} PRs, ${nextStatus.fileChanges} file changes`
                : `${repo.fullName} connected, but history import failed`
            );
            if (nextStatus.status === "complete") {
              router.replace(`/?repo=${data.repo.id}`);
            }
          }
        } catch {
          // Keep polling while the background import is running.
        }
      }, 2000);
    } catch {
      setStatus("Could not connect repository");
      setIsConnectingRepo(false);
    } finally {
      // The polling loop owns the loading state after a successful connection.
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession({ authenticated: false, user: null });
    setRepos([]);
    setSelectedRepoId("");
    setStatus("Signed out");
  }

  return (
    <section className="glass-card p-5 anim-slide-up">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          {/* GitHub icon */}
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dp-surface-2)]">
            <svg className="h-5 w-5 text-[var(--dp-text-2)]" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--dp-text)]">GitHub Connection</h2>
            <p className="text-xs text-[var(--dp-text-3)]">{status}</p>
          </div>
        </div>

        {session?.authenticated ? (
          <button
            className="w-fit rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-sm font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-rose)] hover:text-[var(--dp-rose)]"
            onClick={logout}
            type="button"
          >
            Sign out
          </button>
        ) : githubConfig?.configured ? (
          <a
            className="w-fit rounded-xl bg-[var(--dp-indigo)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90"
            href="/api/auth/github/start"
          >
            Sign in with GitHub
          </a>
        ) : (
          <button
            className="w-fit cursor-not-allowed rounded-xl bg-[var(--dp-surface-3)] px-4 py-2 text-sm font-medium text-[var(--dp-text-3)]"
            disabled
            type="button"
          >
            GitHub setup needed
          </button>
        )}
      </div>

      {!session?.authenticated && githubConfig && !githubConfig.configured ? (
        <div className="mt-4 rounded-xl border border-[var(--dp-amber)] bg-[rgba(245,158,11,0.06)] p-3 text-xs text-[var(--dp-amber)]">
          Create a GitHub OAuth App, then add its client ID and secret to <code className="rounded bg-[var(--dp-surface-2)] px-1 py-0.5" style={{ fontFamily: "var(--font-mono), monospace" }}>.env</code>.
          Callback URL: <code className="rounded bg-[var(--dp-surface-2)] px-1 py-0.5" style={{ fontFamily: "var(--font-mono), monospace" }}>{githubConfig.callbackUrl}</code>
        </div>
      ) : null}

      {session?.authenticated ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--dp-indigo)] text-sm font-bold text-white">
              {(session.user?.name ?? session.user?.githubLogin ?? "U").charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--dp-text)]">
                {session.user?.name ?? session.user?.githubLogin}
              </p>
              <p className="text-xs text-[var(--dp-text-3)]">
                @{session.user?.githubLogin ?? "github"}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <button
              className="w-fit rounded-xl bg-[var(--dp-indigo)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isLoadingRepos}
              onClick={loadRepos}
              type="button"
            >
              {isLoadingRepos ? "Loading..." : "Load repos"}
            </button>

            <select
              className="min-h-10 flex-1 rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-sm text-[var(--dp-text)]"
              onChange={(event) => setSelectedRepoId(event.target.value)}
              value={selectedRepoId}
            >
              <option value="">Select a repository</option>
              {repos.map((repo) => (
                <option key={repo.githubId} value={repo.githubId}>
                  {connectedGithubIds.has(repo.githubId) ? `✓ ${repo.fullName} (connected)` : repo.fullName}
                </option>
              ))}
            </select>

            <button
              className={`w-fit rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                connectedGithubIds.has(selectedRepoId)
                  ? "border border-[var(--dp-emerald)] bg-transparent text-[var(--dp-emerald)]"
                  : "bg-[var(--dp-surface-3)] text-[var(--dp-text)] hover:bg-[var(--dp-surface-2)]"
              }`}
              disabled={!selectedRepoId || isConnectingRepo || connectedGithubIds.has(selectedRepoId)}
              onClick={connectRepo}
              type="button"
            >
              {isConnectingRepo ? "Connecting..." : connectedGithubIds.has(selectedRepoId) ? "✓ Connected" : "Connect repo"}
            </button>
          </div>

          {backfillStatus && backfillStatus.status !== "complete" ? (
            <div className="mt-4 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] px-4 py-3 text-xs text-[var(--dp-text-2)]">
              <div className="flex items-center justify-between gap-3">
                <span>
                  {backfillStatus.status === "failed" ? "History import failed" : "Importing the last 90 days"}
                </span>
                <span className="font-mono text-[var(--dp-text-3)]">
                  {backfillStatus.pullRequests} PRs · {backfillStatus.fileChanges} file changes
                </span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
