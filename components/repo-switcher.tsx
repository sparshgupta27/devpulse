"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";

type ConnectedRepo = {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  backfillStatus: string;
};

export function RepoSwitcher({
  activeRepoId,
  activeRepoFullName
}: {
  activeRepoId: string | null;
  activeRepoFullName?: string;
}) {
  const router = useRouter();
  const [repos, setRepos] = useState<ConnectedRepo[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentRepo = repos.find((r) => r.id === activeRepoId);
  const fallbackRepo = repos.length > 0 ? repos[0] : null;
  const displayRepo = currentRepo ?? fallbackRepo;
  const displayLabel =
    activeRepoFullName ??
    (displayRepo ? displayRepo.fullName : "Select repository");
  const isConnected = Boolean(activeRepoId || repos.length > 0);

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

    // Re-check every 8 seconds for newly connected repos
    const interval = window.setInterval(loadRepos, 8000);
    return () => window.clearInterval(interval);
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

  function switchRepo(repoId: string) {
    router.push(`/repo/${repoId}`);
    setIsOpen(false);
  }

  return (
    <div className="repo-switcher" ref={dropdownRef}>
      <button
        className="repo-switcher__trigger group transition-all duration-200 hover:border-[var(--dp-accent)]"
        id="repo-switcher-trigger"
        onClick={() => repos.length > 0 ? setIsOpen(!isOpen) : undefined}
        title={isConnected ? `Connected: ${displayLabel}` : "No repository connected"}
        type="button"
      >
        <div
          className="repo-switcher__indicator transition-colors duration-300"
          style={{
            backgroundColor: isConnected ? "var(--dp-emerald)" : "var(--dp-amber)",
            boxShadow: isConnected ? "0 0 6px rgba(16, 185, 129, 0.4)" : "none"
          }}
        />
        <span className="repo-switcher__label max-w-[180px] sm:max-w-[240px] truncate">
          {isConnected ? (
            <span className="flex items-center gap-1.5 truncate">
              <span className="text-[10px] text-[var(--dp-emerald)] font-semibold uppercase tracking-wider shrink-0">
                Connected
              </span>
              <span className="text-[var(--dp-text-3)] shrink-0">·</span>
              <span className="truncate text-[var(--dp-text)] font-mono text-[11px]">
                {displayLabel}
              </span>
            </span>
          ) : (
            <span className="text-[var(--dp-text-2)]">{displayLabel}</span>
          )}
        </span>
        {repos.length > 0 && (
          <svg
            className={`repo-switcher__chevron transition-transform duration-200 ${isOpen ? "repo-switcher__chevron--open" : ""}`}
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
        )}
      </button>

      {isOpen && repos.length > 0 && (
        <div className="repo-switcher__dropdown animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--dp-text-3)] border-b border-[var(--dp-border-subtle)]">
            Connected Repositories ({repos.length})
          </div>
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
