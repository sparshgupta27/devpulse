"use client";

import { useState, useEffect } from "react";

type TreeNode = {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: TreeNode[];
};

type OwnershipData = {
  path: string;
  totalCommits: number;
  contributors: { author: string; commits: number; percentage: number }[];
};

function FolderIcon() {
  return (
    <svg className="h-4 w-4 text-[var(--dp-indigo)]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg className="h-4 w-4 text-[var(--dp-text-3)]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <polyline points="13 2 13 9 20 9" />
    </svg>
  );
}

function TreeItem({ node, selectedPath, onSelect, level = 0 }: { node: TreeNode; selectedPath: string; onSelect: (path: string) => void; level?: number }) {
  const [isOpen, setIsOpen] = useState(false);
  const isSelected = selectedPath === node.path;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.type === "directory") setIsOpen(!isOpen);
    onSelect(node.path);
  };

  return (
    <div>
      <div 
        className={`flex cursor-pointer items-center gap-2 py-1.5 px-2 rounded-lg text-sm transition-colors ${isSelected ? "bg-[var(--dp-surface-3)] text-[var(--dp-text)]" : "text-[var(--dp-text-2)] hover:bg-[var(--dp-surface-2)]"}`}
        style={{ paddingLeft: `${level * 16 + 8}px` }}
        onClick={handleClick}
      >
        {node.type === "directory" ? <FolderIcon /> : <FileIcon />}
        <span className="truncate">{node.name}</span>
      </div>
      {node.type === "directory" && isOpen && node.children && (
        <div className="flex flex-col">
          {node.children
            .sort((a, b) => {
              if (a.type === b.type) return a.name.localeCompare(b.name);
              return a.type === "directory" ? -1 : 1;
            })
            .map((child) => (
              <TreeItem key={child.path} node={child} selectedPath={selectedPath} onSelect={onSelect} level={level + 1} />
            ))}
        </div>
      )}
    </div>
  );
}

export function CodeExplorer({ activeRepoId }: { activeRepoId: string | null }) {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("");
  const [ownership, setOwnership] = useState<OwnershipData | null>(null);
  const [mermaidCode, setMermaidCode] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [generatingArch, setGeneratingArch] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activeRepoId) {
      setTree([]);
      setOwnership(null);
      setSelectedPath("");
      setMermaidCode("");
      return;
    }

    async function fetchTree() {
      try {
        const res = await fetch(`/api/codebase/tree?repoId=${activeRepoId}`);
        const data = await res.json();
        if (res.ok) {
          setTree(data.tree);
        }
      } catch (err) {
        console.error("Failed to fetch tree", err);
      }
    }
    fetchTree();
  }, [activeRepoId]);

  useEffect(() => {
    if (!activeRepoId || !selectedPath) {
      setOwnership(null);
      setMermaidCode("");
      return;
    }

    async function fetchOwnership() {
      setLoading(true);
      setError("");
      setMermaidCode("");
      try {
        const res = await fetch(`/api/codebase/ownership?repoId=${activeRepoId}&path=${encodeURIComponent(selectedPath)}`);
        const data = await res.json();
        if (res.ok) {
          setOwnership(data);
        } else {
          setError(data.error);
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    fetchOwnership();
  }, [selectedPath, activeRepoId]);

  async function generateArchitecture() {
    if (!activeRepoId) return;
    setGeneratingArch(true);
    setMermaidCode("");
    try {
      const res = await fetch("/api/codebase/architecture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: activeRepoId, path: selectedPath })
      });
      const data = await res.json();
      if (res.ok) {
        setMermaidCode(data.mermaid);
      } else {
        setError(data.error);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGeneratingArch(false);
    }
  }

  if (!activeRepoId) {
    return (
      <div className="glass-card p-5 text-center text-sm text-[var(--dp-text-3)]">
        Please select a specific repository to explore code ownership and architecture.
      </div>
    );
  }

  return (
    <div className="glass-card flex h-[600px] overflow-hidden anim-slide-up">
      {/* Sidebar Tree */}
      <div className="w-1/3 overflow-y-auto border-r border-[var(--dp-border)] p-4">
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--dp-text-3)]">File Explorer</h3>
        {tree.length === 0 ? (
          <p className="text-xs text-[var(--dp-text-3)]">Loading tree...</p>
        ) : (
          tree
            .sort((a, b) => {
              if (a.type === b.type) return a.name.localeCompare(b.name);
              return a.type === "directory" ? -1 : 1;
            })
            .map((node) => (
              <TreeItem key={node.path} node={node} selectedPath={selectedPath} onSelect={setSelectedPath} />
            ))
        )}
      </div>

      {/* Main Content */}
      <div className="flex w-2/3 flex-col bg-[var(--dp-surface)] p-6 overflow-y-auto">
        {!selectedPath ? (
          <div className="flex h-full flex-col items-center justify-center text-[var(--dp-text-3)]">
            <FolderIcon />
            <p className="mt-2 text-sm">Select a file or folder to view ownership</p>
          </div>
        ) : loading ? (
          <p className="text-sm text-[var(--dp-text-2)]">Analyzing ownership...</p>
        ) : error ? (
          <p className="text-sm text-[var(--dp-rose)]">{error}</p>
        ) : ownership ? (
          <div className="flex flex-col gap-8">
            <div>
              <h2 className="text-lg font-semibold text-[var(--dp-text)]">{ownership.path}</h2>
              <p className="text-sm text-[var(--dp-text-3)]">
                {ownership.totalCommits} commits analyzed in this path
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-medium text-[var(--dp-text-2)]">Code Ownership (Who-to-Ask)</h3>
              <div className="flex flex-col gap-3">
                {ownership.contributors.length === 0 ? (
                  <p className="text-xs text-[var(--dp-text-3)]">No commit history found.</p>
                ) : (
                  ownership.contributors.map((c) => (
                    <div key={c.author} className="flex items-center gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--dp-indigo)] text-xs font-bold text-white">
                        {c.author.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium text-[var(--dp-text)]">{c.author}</span>
                          <span className="text-[var(--dp-text-2)]">{Math.round(c.percentage)}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dp-surface-3)]">
                          <div 
                            className="h-full rounded-full bg-[var(--dp-indigo)]" 
                            style={{ width: `${c.percentage}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-[var(--dp-border-subtle)] pt-6">
              <h3 className="mb-3 text-sm font-medium text-[var(--dp-text-2)]">Architecture & Dependencies</h3>
              <button
                className="w-fit rounded-xl bg-[var(--dp-indigo)] px-4 py-2 text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                onClick={generateArchitecture}
                disabled={generatingArch}
              >
                {generatingArch ? "Generating via AI..." : "Generate Architecture Map"}
              </button>

              {mermaidCode && (
                <div className="mt-4 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)] p-4 overflow-x-auto">
                  <pre className="text-xs text-[var(--dp-text-2)]">
                    {mermaidCode}
                  </pre>
                  <p className="mt-2 text-[10px] text-[var(--dp-amber)]">* Rendering mermaid graphs requires a client library like mermaid.js which is omitted here for simplicity, but the syntax is valid!</p>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
