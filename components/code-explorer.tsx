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
  const [mermaidCode, setMermaidCode] = useState<string>("");
  const [generatingArch, setGeneratingArch] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activeRepoId) {
      setTree([]);
      setSelectedPath("");
      setMermaidCode("");
      return;
    }

    let isSubscribed = true;

    async function fetchTree() {
      try {
        const res = await fetch(`/api/codebase/tree?repoId=${activeRepoId}`);
        const data = await res.json();
        if (res.ok && data.tree?.length > 0 && isSubscribed) {
          setTree(data.tree);
        }
      } catch (err) {
        console.error("Failed to fetch tree", err);
      }
    }

    fetchTree();

    const pollInterval = setInterval(() => {
      if (tree.length === 0) fetchTree();
    }, 3000);

    return () => {
      isSubscribed = false;
      clearInterval(pollInterval);
    };
  }, [activeRepoId, tree.length]);

  async function generateArchitecture() {
    if (!activeRepoId) return;
    setGeneratingArch(true);
    setMermaidCode("");
    setError("");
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

  if (!activeRepoId || tree.length === 0) {
    return null; // Only appear when the project is indexed and the tree exists
  }

  return (
    <div className="glass-card flex h-[600px] overflow-hidden anim-slide-up mt-6">
      {/* Sidebar Tree */}
      <div className="w-1/3 overflow-y-auto border-r border-[var(--dp-border)] p-4">
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--dp-text-3)]">Codebase Structure</h3>
        {tree
          .sort((a, b) => {
            if (a.type === b.type) return a.name.localeCompare(b.name);
            return a.type === "directory" ? -1 : 1;
          })
          .map((node) => (
            <TreeItem key={node.path} node={node} selectedPath={selectedPath} onSelect={setSelectedPath} />
          ))}
      </div>

      {/* Main Content */}
      <div className="flex w-2/3 flex-col bg-[var(--dp-surface)] p-6 overflow-y-auto">
        {!selectedPath ? (
          <div className="flex h-full flex-col items-center justify-center text-[var(--dp-text-3)]">
            <FolderIcon />
            <p className="mt-2 text-sm">Select a file or folder to visualize its architecture</p>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-[var(--dp-text)]">{selectedPath}</h2>
              <p className="text-sm text-[var(--dp-text-3)]">Explore the architecture and dependencies</p>
            </div>

            <div className="flex-1 flex flex-col">
              <button
                className="w-fit rounded-xl bg-[var(--dp-indigo)] px-4 py-2 text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                onClick={generateArchitecture}
                disabled={generatingArch}
              >
                {generatingArch ? "Analyzing architecture..." : "Generate Architecture Diagram"}
              </button>

              {error && <p className="mt-4 text-sm text-[var(--dp-rose)]">{error}</p>}

              {mermaidCode && (
                <div className="mt-6 flex-1 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)] p-4 overflow-auto min-h-[300px]">
                  <h3 className="mb-3 text-xs font-medium text-[var(--dp-text-3)] uppercase tracking-wide">Mermaid Graph</h3>
                  <pre className="text-xs text-[var(--dp-text-2)] font-mono">
                    {mermaidCode}
                  </pre>
                  <p className="mt-4 text-[10px] text-[var(--dp-amber)]">* Rendering mermaid graphs visually requires adding mermaid.js. You can copy this code to the Mermaid Live Editor for now.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
