import { createHash } from "node:crypto";
import { cachedFetch } from "@/lib/redis";

type GitHubTokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type GitHubUserResponse = {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
};

type GitHubEmailResponse = {
  email: string;
  primary: boolean;
  verified: boolean;
};

export type GitHubRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  owner: {
    login: string;
  };
};

export type GitHubPullRequest = {
  number: number;
  node_id: string;
  title: string;
  state: string;
  user: { login: string };
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  merged_at: string | null;
  additions?: number;
  deletions?: number;
  changed_files?: number;
};

export type GitHubCommit = {
  sha: string;
  commit: {
    message: string;
    author: { name: string | null; email: string | null; date: string | null } | null;
  };
  author: { login: string } | null;
};

export type GitHubCommitFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
};

const GITHUB_TIMEOUT_MS = 30_000;

const githubApiHeaders = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28"
};

export function getGitHubOAuthConfig() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const appUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

  if (!clientId || !clientSecret) {
    throw new Error("GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are required.");
  }

  return {
    clientId,
    clientSecret,
    callbackUrl: `${appUrl}/api/auth/github/callback`,
    scopes: process.env.GITHUB_OAUTH_SCOPES ?? "read:user user:email repo admin:repo_hook"
  };
}

export async function githubFetch<T>(endpoint: string, token: string, options: RequestInit = {}) {
  const response = await fetch(`https://api.github.com${endpoint}`, {
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    ...options,
    headers: {
      ...githubApiHeaders,
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {})
    }
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`GitHub API error ${response.status}: ${error}`);
  }

  return (await response.json()) as T;
}

export async function installGitHubWebhook(owner: string, repo: string, token: string) {
  const appUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const webhookUrl = `${appUrl.replace(/\/$/, "")}/api/github/webhook`;
  const hooks = await githubFetch<Array<{ id: number; config?: { url?: string } }>>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/hooks?per_page=100`,
    token
  );
  const existing = hooks.find((hook) => hook.config?.url === webhookUrl);

  if (existing) {
    return existing.id;
  }

  const created = await githubFetch<{ id: number }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/hooks`,
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "web",
        active: true,
        events: ["push", "pull_request", "pull_request_review"],
        config: {
          url: webhookUrl,
          content_type: "json",
          secret: process.env.GITHUB_WEBHOOK_SECRET ?? "",
          insecure_ssl: "0"
        }
      })
    }
  );

  return created.id;
}

export async function fetchGitHubPullRequests(owner: string, repo: string, token: string, days = 90) {
  const tokenFingerprint = createHash("sha256").update(token).digest("hex").slice(0, 16);
  return cachedFetch(
    `github:prs:${owner}:${repo}:${days}:${tokenFingerprint}`,
    async () => {
      const since = Date.now() - days * 24 * 60 * 60 * 1000;
      const results: GitHubPullRequest[] = [];

      for (let page = 1; page <= 20; page += 1) {
        const prs = await githubFetch<GitHubPullRequest[]>(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=${page}`,
          token
        );

        if (!prs.length) break;
        results.push(...prs.filter((pr) => new Date(pr.created_at).getTime() >= since));
        if (prs.length < 100 || new Date(prs[prs.length - 1].updated_at).getTime() < since) break;
      }

      return results;
    },
    600
  );
}

export async function fetchGitHubCommits(owner: string, repo: string, token: string, days = 90) {
  const tokenFingerprint = createHash("sha256").update(token).digest("hex").slice(0, 16);
  return cachedFetch(
    `github:commits:${owner}:${repo}:${days}:${tokenFingerprint}`,
    async () => {
      const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const results: GitHubCommit[] = [];

      for (let page = 1; page <= 20; page += 1) {
        const commits = await githubFetch<GitHubCommit[]>(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?since=${encodeURIComponent(sinceDate.toISOString())}&per_page=100&page=${page}`,
          token
        );
        if (!commits.length) break;
        results.push(...commits);
        if (commits.length < 100) break;
      }

      return results;
    },
    600
  );
}

export async function fetchGitHubCommitFiles(owner: string, repo: string, sha: string, token: string) {
  const commit = await githubFetch<{ files?: GitHubCommitFile[] }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
    token
  );
  return commit.files ?? [];
}

export async function exchangeCodeForToken(code: string) {
  const config = getGitHubOAuthConfig();

  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl
    })
  });

  const data = (await response.json()) as GitHubTokenResponse;

  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description ?? data.error ?? "GitHub token exchange failed.");
  }

  return data.access_token;
}

export async function fetchGitHubUser(accessToken: string) {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      ...githubApiHeaders,
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error("Failed to load GitHub user.");
  }

  return (await response.json()) as GitHubUserResponse;
}

export async function fetchPrimaryGitHubEmail(accessToken: string) {
  const response = await fetch("https://api.github.com/user/emails", {
    headers: {
      ...githubApiHeaders,
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    return null;
  }

  const emails = (await response.json()) as GitHubEmailResponse[];
  return emails.find((email) => email.primary && email.verified)?.email ?? null;
}

export async function fetchGitHubRepos(accessToken: string) {
  const response = await fetch(
    "https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member",
    {
      headers: {
        ...githubApiHeaders,
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!response.ok) {
    throw new Error("Failed to load GitHub repositories.");
  }

  return (await response.json()) as GitHubRepo[];
}

export type GitHubTreeItem = {
  path: string;
  mode: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
};

/**
 * Fetch the full file tree of a repository's default branch using the
 * recursive tree API (single request for the entire tree).
 */
export async function fetchGitHubRepoTree(owner: string, repo: string, token: string): Promise<GitHubTreeItem[]> {
  const data = await githubFetch<{ tree: GitHubTreeItem[]; truncated: boolean }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`,
    token
  );
  return data.tree.filter((item) => item.type === "blob");
}

/**
 * Fetch the raw content of a single file from GitHub.
 * Uses the raw media type to get the file content directly as text.
 */
export async function fetchGitHubFileContent(
  owner: string,
  repo: string,
  filePath: string,
  token: string
): Promise<string> {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(filePath)}`,
    {
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
      headers: {
        ...githubApiHeaders,
        Accept: "application/vnd.github.raw+json",
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch ${filePath}: ${response.status}`);
  }

  return response.text();
}
