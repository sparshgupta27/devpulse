"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type ConnectedRepo = {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  backfillStatus: string;
};

export function RepoSwitcher({ activeRepoId }: { activeRepoId: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [repos, setRepos] = useState<ConnectedRepo[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentRepo = repos.find((r) => r.id === activeRepoId);
  const displayLabel = currentRepo ? currentRepo.fullName : "All Repositories";

  useEffect(() => {
    async function loadRepos() {
      try {
        const response = await fetch("/api/github/repos/connected");
        if (!response.ok) return;
        const data = (await response.json()) as { repos: ConnectedRepo[] };
        setRepos(data.repos);
      } catch {
        // Silently fail — the switcher just won't show repos
      } finally {
        setIsLoading(false);
      }
    }

    loadRepos();
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function switchRepo(repoId: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (repoId) {
      params.set("repo", repoId);
    } else {
      params.delete("repo");
    }
    const query = params.toString();
    router.replace(query ? `/?${query}` : "/", { scroll: false });
    setIsOpen(false);
  }

  if (isLoading || repos.length === 0) {
    return null;
  }

  return (
    <div className="repo-switcher" ref={dropdownRef}>
      <button
        className="repo-switcher__trigger"
        id="repo-switcher-trigger"
        onClick={() => setIsOpen(!isOpen)}
        type="button"
      >
        <div className="repo-switcher__indicator" />
        <span className="repo-switcher__label">{displayLabel}</span>
        <svg
          className={`repo-switcher__chevron ${isOpen ? "repo-switcher__chevron--open" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.5}
          viewBox="0 0 24 24"
          width={12}
          height={12}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <div className="repo-switcher__dropdown">
          <button
            className={`repo-switcher__option ${!activeRepoId ? "repo-switcher__option--active" : ""}`}
            id="repo-switcher-all"
            onClick={() => switchRepo(null)}
            type="button"
          >
            <div className="repo-switcher__option-icon repo-switcher__option-icon--all">
              <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" width={12} height={12}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </div>
            <span>All Repositories</span>
            {!activeRepoId && <div className="repo-switcher__check" />}
          </button>

          <div className="repo-switcher__divider" />

          {repos.map((repo) => (
            <button
              className={`repo-switcher__option ${activeRepoId === repo.id ? "repo-switcher__option--active" : ""}`}
              id={`repo-switcher-${repo.id}`}
              key={repo.id}
              onClick={() => switchRepo(repo.id)}
              type="button"
            >
              <div className="repo-switcher__option-icon">
                <svg fill="currentColor" viewBox="0 0 24 24" width={12} height={12}>
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                </svg>
              </div>
              <div className="repo-switcher__option-text">
                <span className="repo-switcher__option-name">{repo.name}</span>
                <span className="repo-switcher__option-owner">{repo.owner}</span>
              </div>
              {repo.backfillStatus === "in_progress" && (
                <span className="repo-switcher__badge">syncing</span>
              )}
              {activeRepoId === repo.id && <div className="repo-switcher__check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
