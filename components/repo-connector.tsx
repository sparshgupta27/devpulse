"use client";

import { useEffect, useState, useRef } from "react";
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

const SARCASTIC_LOADING_QUIPS = [
  "Negotiating with GitHub's Octocat...",
  "Counting all the TODO comments you swore you'd fix...",
  "Searching for that one commit titled 'fixed stuff'...",
  "Untangling git rebase history (no judgment here)...",
  "Consulting Stack Overflow for moral support...",
  "Bribing GitHub's rate limiter with virtual coffee...",
  "Wondering why there are 14 branches named 'final-fix-v2'...",
  "Blaming git blame for everything...",
  "Fetching commits faster than your last build failed...",
  "Auditing code: 99% bugs, 1% pure confidence...",
  "Praising the compiler gods for safe passage..."
];

export function RepoConnector() {
  const router = useRouter();
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [githubConfig, setGithubConfig] = useState<GitHubConfigResponse | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState("");
  const [, setConnectedGithubIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState("Checking GitHub connection...");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [isConnectingRepo, setIsConnectingRepo] = useState(false);
  const [quipIndex, setQuipIndex] = useState(0);
  const [backfillStatus, setBackfillStatus] = useState<{
    status: string;
    fileChanges: number;
    pullRequests: number;
  } | null>(null);

  const quipIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Rotate witty sarcastic quips while loading
  useEffect(() => {
    if (isLoadingRepos || isConnectingRepo) {
      setQuipIndex((prev) => (prev + 1) % SARCASTIC_LOADING_QUIPS.length);
      quipIntervalRef.current = setInterval(() => {
        setQuipIndex((prev) => (prev + 1) % SARCASTIC_LOADING_QUIPS.length);
      }, 2500);
    } else {
      if (quipIntervalRef.current) {
        clearInterval(quipIntervalRef.current);
      }
    }
    return () => {
      if (quipIntervalRef.current) clearInterval(quipIntervalRef.current);
    };
  }, [isLoadingRepos, isConnectingRepo]);

  useEffect(() => {
    // Check URL parameters for auth feedback
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const authParam = params.get("auth");
      const reasonParam = params.get("reason");
      if (authParam === "failed") {
        setAuthError(
          reasonParam
            ? decodeURIComponent(reasonParam)
            : "GitHub authentication was declined or callback URL mismatched."
        );
      }
    }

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
            ? "Sign in with GitHub to load repositories"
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
              router.push(`/repo/${data.repo.id}`);
            }
          }
        } catch {
          // Keep polling while the background import is running.
        }
      }, 2000);
    } catch {
      setStatus("Could not connect repository");
      setIsConnectingRepo(false);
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
    <section className="surface-card p-6 anim-slide-up border border-[var(--dp-border)]">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3.5">
          {/* GitHub Icon Badge */}
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-surface-2)] border border-[var(--dp-border)] text-[var(--dp-text)]">
            <svg className="h-5.5 w-5.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[var(--dp-text)]">GitHub Stream Integration</h2>
              <span className={`inline-block h-2 w-2 rounded-full ${session?.authenticated ? "bg-[var(--dp-emerald)]" : "bg-[var(--dp-amber)]"}`} />
            </div>
            <p className="text-xs text-[var(--dp-text-3)] font-mono">
              {isLoadingRepos || isConnectingRepo
                ? SARCASTIC_LOADING_QUIPS[quipIndex]
                : status}
            </p>
          </div>
        </div>

        {session?.authenticated ? (
          <button
            className="btn-secondary text-xs"
            onClick={logout}
            type="button"
          >
            Sign out
          </button>
        ) : githubConfig?.configured ? (
          <a
            className="btn-primary text-xs"
            href="/api/auth/github/start"
          >
            Sign in with GitHub ↗
          </a>
        ) : (
          <button
            className="btn-secondary text-xs opacity-60 cursor-not-allowed"
            disabled
            type="button"
          >
            GitHub setup needed
          </button>
        )}
      </div>

      {authError ? (
        <div className="mt-4 rounded-xl border border-[var(--dp-rose)] bg-[var(--dp-rose-bg)] p-3 text-xs text-[var(--dp-rose)]">
          <p className="font-semibold mb-1">⚠️ GitHub Authentication Failed ({authError})</p>
          <p className="text-[11px] text-[var(--dp-text-2)]">
            Please check your GitHub OAuth App settings at <strong>github.com &gt; Settings &gt; Developer settings &gt; OAuth Apps</strong>:
          </p>
          <ul className="mt-1 list-disc list-inside space-y-0.5 text-[11px] text-[var(--dp-text-2)]">
            <li>Authorization callback URL must be: <code className="rounded bg-[var(--dp-surface-2)] px-1 font-mono">{githubConfig?.callbackUrl ?? "http://localhost:3000/api/auth/github/callback"}</code></li>
            <li>Make sure <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in <code className="rounded bg-[var(--dp-surface-2)] px-1 font-mono">.env</code> match your GitHub OAuth App.</li>
          </ul>
        </div>
      ) : null}

      {!session?.authenticated && githubConfig && !githubConfig.configured ? (
        <div className="mt-4 rounded-xl border border-[var(--dp-amber)] bg-[var(--dp-amber-bg)] p-3 text-xs text-[var(--dp-amber)]">
          Create a GitHub OAuth App, then add its client ID and secret to <code className="rounded bg-[var(--dp-surface-2)] px-1.5 py-0.5 font-mono">.env</code>.
          Callback URL: <code className="rounded bg-[var(--dp-surface-2)] px-1.5 py-0.5 font-mono">{githubConfig.callbackUrl}</code>
        </div>
      ) : null}

      {session?.authenticated ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)]/60 p-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--dp-accent)] text-xs font-bold text-[#1a1708]">
              {(session.user?.name ?? session.user?.githubLogin ?? "U").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--dp-text)]">
                {session.user?.name ?? session.user?.githubLogin}
              </p>
              <p className="text-xs text-[var(--dp-text-3)] font-mono">
                @{session.user?.githubLogin ?? "github"}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              className="btn-secondary text-xs shrink-0"
              disabled={isLoadingRepos}
              onClick={loadRepos}
              type="button"
            >
              {isLoadingRepos ? (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Loading...
                </span>
              ) : (
                "Load repos"
              )}
            </button>

            <select
              className="min-h-10 flex-1 rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-xs font-medium text-[var(--dp-text)] focus:border-[var(--dp-accent)] focus:outline-none"
              onChange={(event) => setSelectedRepoId(event.target.value)}
              value={selectedRepoId}
            >
              <option value="">Select a repository</option>
              {repos.map((repo) => (
                <option key={repo.githubId} value={repo.githubId}>
                  {repo.fullName}
                </option>
              ))}
            </select>

            <button
              className="btn-primary text-xs shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
              disabled={!selectedRepoId || isConnectingRepo}
              onClick={connectRepo}
              type="button"
            >
              {isConnectingRepo ? "Connecting..." : "Connect repo"}
            </button>
          </div>

          {/* Sarcastic loading banner when fetching repos */}
          {isLoadingRepos && (
            <div className="lg:col-span-2 rounded-xl border border-[var(--dp-accent)]/40 bg-[var(--dp-ochre-bg)] px-4 py-2.5 text-xs text-[var(--dp-text)] anim-slide-up flex items-center gap-2.5">
              <span className="text-base">☕</span>
              <div className="flex-1">
                <span className="font-semibold text-[var(--dp-accent-hover)] font-mono">
                  {SARCASTIC_LOADING_QUIPS[quipIndex]}
                </span>
                <p className="text-[11px] text-[var(--dp-text-3)]">Fetching your public &amp; private repositories from GitHub.</p>
              </div>
            </div>
          )}

          {backfillStatus && backfillStatus.status !== "complete" ? (() => {
            const isFailed = backfillStatus.status === "failed";
            const prProgress = Math.min(backfillStatus.pullRequests / 20, 1) * 30;
            const fileProgress = Math.min(backfillStatus.fileChanges / 400, 1) * 65;
            const rawPercent = isFailed ? 100 : Math.min(prProgress + fileProgress, 95);
            const percent = Math.round(rawPercent);

            return (
              <div className="mt-2 lg:col-span-2 rounded-xl border border-[var(--dp-accent)] bg-[var(--dp-ochre-bg)] px-4 py-3.5 text-xs text-[var(--dp-text)]">
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <span className="font-semibold flex items-center gap-2">
                    {isFailed ? (
                      <span className="text-[var(--dp-rose)]">✗ History import failed</span>
                    ) : (
                      <>
                        <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[var(--dp-accent)] border-t-transparent animate-spin" />
                        {SARCASTIC_LOADING_QUIPS[quipIndex]}
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--dp-text-2)] tabular-nums">
                    {percent}%
                  </span>
                </div>

                {/* Progress bar */}
                <div className="relative h-2 w-full rounded-full bg-[var(--dp-border)] overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${percent}%`,
                      background: isFailed
                        ? "var(--dp-rose)"
                        : "linear-gradient(90deg, var(--dp-accent), var(--dp-amber))"
                    }}
                  />
                  {!isFailed && percent < 95 && (
                    <div
                      className="absolute inset-y-0 rounded-full opacity-40 animate-pulse"
                      style={{
                        left: `${Math.max(percent - 8, 0)}%`,
                        width: "8%",
                        background: "var(--dp-accent)"
                      }}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--dp-text-3)] font-mono">
                  <span>{backfillStatus.pullRequests} PRs imported</span>
                  <span>{backfillStatus.fileChanges} file changes</span>
                </div>
              </div>
            );
          })() : null}
        </div>
      ) : null}
    </section>
  );
}
