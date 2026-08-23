"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dagre from "dagre";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps
} from "reactflow";
import "reactflow/dist/style.css";
import { aggregateByFolder, type ClusteredEdge, type ClusteredNode } from "@/lib/depgraph";

function FolderNode({ id, data }: NodeProps<{ fileCount: number }>) {
  return (
    <>
      <Handle position={Position.Left} type="target" />
      <div className="flex items-center gap-1.5 overflow-hidden">
        <svg className="h-3.5 w-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
          <path d="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" />
        </svg>
        <span className="truncate">{id}</span>
        <span className="ml-auto shrink-0 rounded-full bg-black/10 px-1.5 py-0.5 text-[9px] font-bold dark:bg-white/10">
          {data.fileCount}
        </span>
      </div>
      <Handle position={Position.Right} type="source" />
    </>
  );
}

function FileNode({ data }: NodeProps<{ label: string; churn: number; topContributor: string | null }>) {
  return (
    <>
      <Handle position={Position.Left} type="target" />
      <div className="flex items-center gap-1.5 overflow-hidden">
        <span className="truncate" style={{ fontFamily: "var(--font-mono), monospace" }}>
          {data.label}
        </span>
        {data.churn > 0 ? <span className="ml-auto shrink-0 text-[9px] opacity-70">{data.churn}×</span> : null}
      </div>
      <Handle position={Position.Right} type="source" />
    </>
  );
}

const nodeTypes = { folderNode: FolderNode, fileNode: FileNode };

type GraphNode = {
  id: string;
  label: string;
  folder: string;
  language: string;
  churn: number;
  topContributor: string | null;
};
type GraphEdgeRaw = { source: string; target: string; circular: boolean };
type GraphResponse = { nodes: GraphNode[]; edges: GraphEdgeRaw[]; truncated: boolean; error?: string };

const folderPalette = ["#3b82f6", "#64748b", "#2563eb", "#0ea5e9", "#94a3b8", "#1d4ed8", "#475569", "#7dd3fc"];
const circularColor = "#e11d48";
const nodeWidth = 190;
const nodeHeight = 38;
const folderNodeWidth = 168;
const folderNodeHeight = 52;
const autoExpandThreshold = 15;
const smoothTransition = "transform 0.32s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.22s ease";

function colorForFolder(folder: string, folders: string[]): string {
  const index = folders.indexOf(folder);
  return folderPalette[index < 0 ? 0 : index % folderPalette.length];
}

function churnBackground(churn: number, maxChurn: number): string {
  if (churn <= 0 || maxChurn <= 0) return "var(--dp-surface)";
  const ratio = Math.min(churn / maxChurn, 1);
  if (ratio < 0.34) return `rgba(59, 130, 246, ${(0.1 + ratio * 0.35).toFixed(2)})`;
  if (ratio < 0.67) return `rgba(217, 119, 6, ${(0.14 + ratio * 0.3).toFixed(2)})`;
  return `rgba(225, 29, 72, ${(0.16 + ratio * 0.32).toFixed(2)})`;
}

function layoutGraph(nodes: Node[], edges: Edge[]): Node[] {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: "LR", nodesep: 26, ranksep: 100 });

  nodes.forEach((node) => {
    const isFolder = node.data?.kind === "folder";
    dagreGraph.setNode(node.id, {
      width: isFolder ? folderNodeWidth : nodeWidth,
      height: isFolder ? folderNodeHeight : nodeHeight
    });
  });
  edges.forEach((edge) => dagreGraph.setEdge(edge.source, edge.target));

  dagre.layout(dagreGraph);

  return nodes.map((node) => {
    const { x, y } = dagreGraph.node(node.id);
    const isFolder = node.data?.kind === "folder";
    const width = isFolder ? folderNodeWidth : nodeWidth;
    const height = isFolder ? folderNodeHeight : nodeHeight;
    return {
      ...node,
      position: { x: x - width / 2, y: y - height / 2 },
      targetPosition: Position.Left,
      sourcePosition: Position.Right
    };
  });
}

function CodebaseGraphInner({ activeRepoId }: { activeRepoId: string | null }) {
  const [status, setStatus] = useState("Select a specific repository to graph its import structure.");
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [rawNodes, setRawNodes] = useState<GraphNode[]>([]);
  const [rawEdges, setRawEdges] = useState<GraphEdgeRaw[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Record<string, unknown>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Record<string, unknown>>([]);
  const { fitView } = useReactFlow();

  const loadGraph = useCallback(async () => {
    if (!activeRepoId) {
      setStatus("Select a specific repository to graph its import structure.");
      return;
    }

    setIsLoading(true);
    setSelectedId(null);
    setStatus("Fetching repo files and parsing imports...");

    try {
      const response = await fetch(`/api/codebase/graph?repoId=${activeRepoId}`, { cache: "no-store" });
      const data = (await response.json()) as GraphResponse;
      if (!response.ok) throw new Error(data.error ?? "Failed to build the graph");
      if (data.error) throw new Error(data.error);

      setRawNodes(data.nodes);
      setRawEdges(data.edges);
      setExpandedFolders(
        data.nodes.length <= autoExpandThreshold ? new Set(data.nodes.map((n) => n.folder)) : new Set()
      );
      setHasLoaded(true);

      const circularCount = data.edges.filter((e) => e.circular).length;
      setStatus(
        data.nodes.length === 0
          ? "No JS/TS import relationships found"
          : `${data.nodes.length} files, ${data.edges.length} import edges` +
              (circularCount ? ` — ${circularCount} in circular dependencies` : "") +
              (data.truncated ? " (truncated to keep it readable)" : "")
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to build the graph");
    } finally {
      setIsLoading(false);
    }
  }, [activeRepoId]);

  useEffect(() => {
    if (activeRepoId) {
      loadGraph();
    } else {
      setHasLoaded(false);
      setRawNodes([]);
      setRawEdges([]);
      setStatus("Select a specific repository to graph its import structure.");
    }
  }, [activeRepoId, loadGraph]);

  const folders = useMemo(() => Array.from(new Set(rawNodes.map((n) => n.folder))).sort(), [rawNodes]);

  const inDegree = useMemo(() => {
    const counts = new Map<string, number>();
    for (const edge of rawEdges) counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
    return counts;
  }, [rawEdges]);

  const maxChurn = useMemo(() => rawNodes.reduce((max, node) => Math.max(max, node.churn), 0), [rawNodes]);

  const mostDependedUpon = useMemo(
    () =>
      rawNodes
        .map((node) => ({ ...node, dependents: inDegree.get(node.id) ?? 0 }))
        .filter((node) => node.dependents > 0)
        .sort((a, b) => b.dependents - a.dependents)
        .slice(0, 8),
    [rawNodes, inDegree]
  );

  const circularEdgeCount = useMemo(() => rawEdges.filter((e) => e.circular).length, [rawEdges]);

  useEffect(() => {
    if (rawNodes.length === 0) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const clustered = aggregateByFolder(rawNodes, rawEdges, expandedFolders);

    const rfNodes: Node[] = clustered.nodes.map((clusteredNode: ClusteredNode<GraphNode>) => {
      if (clusteredNode.kind === "folder") {
        const color = colorForFolder(clusteredNode.id, folders);
        return {
          id: clusteredNode.id,
          type: "folderNode",
          data: { kind: "folder", fileCount: clusteredNode.fileCount },
          position: { x: 0, y: 0 },
          style: {
            width: folderNodeWidth,
            padding: "10px 14px",
            borderRadius: 12,
            border: `1.5px solid ${color}90`,
            background: `${color}1e`,
            color: "var(--dp-text)",
            fontWeight: 600,
            fontSize: 12,
            cursor: "pointer",
            transition: smoothTransition
          }
        };
      }

      const file = clusteredNode.file;
      const color = colorForFolder(file.folder, folders);
      return {
        id: clusteredNode.id,
        type: "fileNode",
        data: { kind: "file", folder: file.folder, label: file.label, churn: file.churn, topContributor: file.topContributor },
        position: { x: 0, y: 0 },
        style: {
          width: nodeWidth,
          fontSize: 11,
          padding: "6px 10px 6px 11px",
          borderRadius: 8,
          border: `1px solid ${color}55`,
          borderLeft: `3px solid ${color}`,
          background: churnBackground(file.churn, maxChurn),
          color: "var(--dp-text)",
          cursor: "pointer",
          transition: smoothTransition
        }
      };
    });

    const rfEdges: Edge[] = clustered.edges.map((clusteredEdge: ClusteredEdge) => ({
      id: `${clusteredEdge.source}=>${clusteredEdge.target}`,
      source: clusteredEdge.source,
      target: clusteredEdge.target,
      animated: clusteredEdge.circular,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 14,
        height: 14,
        color: clusteredEdge.circular ? circularColor : "var(--dp-text-3)"
      },
      style: {
        stroke: clusteredEdge.circular ? circularColor : "var(--dp-text-3)",
        strokeWidth: Math.min(1 + clusteredEdge.weight * 0.4, 4),
        opacity: clusteredEdge.circular ? 0.85 : 0.5,
        strokeDasharray: clusteredEdge.circular ? "5 3" : undefined,
        transition: "opacity 0.22s ease"
      }
    }));

    setNodes(layoutGraph(rfNodes, rfEdges));
    setEdges(rfEdges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawNodes, rawEdges, expandedFolders, folders, maxChurn]);

  useEffect(() => {
    if (!focusId) return;
    if (!nodes.some((node) => node.id === focusId)) return;

    const raf = requestAnimationFrame(() => {
      fitView({ nodes: [{ id: focusId }], duration: 550, padding: 1.6, maxZoom: 1.3 });
    });
    setFocusId(null);
    return () => cancelAnimationFrame(raf);
  }, [nodes, focusId, fitView]);

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.data?.kind === "folder") {
      setExpandedFolders((previous) => {
        const next = new Set(previous);
        if (next.has(node.id)) next.delete(node.id);
        else next.add(node.id);
        return next;
      });
      setSelectedId(null);
    } else {
      setSelectedId((current) => (current === node.id ? null : node.id));
    }
  }, []);

  function focusFile(fileId: string, folder: string) {
    setExpandedFolders((previous) => (previous.has(folder) ? previous : new Set(previous).add(folder)));
    setSelectedId(fileId);
    setFocusId(fileId);
  }

  const connectedIds = useMemo(() => {
    if (!selectedId) return null;
    const related = new Set<string>([selectedId]);
    for (const edge of edges) {
      if (edge.source === selectedId) related.add(edge.target as string);
      if (edge.target === selectedId) related.add(edge.source as string);
    }
    return related;
  }, [selectedId, edges]);

  const displayNodes = useMemo(() => {
    if (!connectedIds) return nodes;
    return nodes.map((node) => ({ ...node, style: { ...node.style, opacity: connectedIds.has(node.id) ? 1 : 0.15 } }));
  }, [nodes, connectedIds]);

  const displayEdges = useMemo(() => {
    if (!connectedIds) return edges;
    return edges.map((edge) => ({
      ...edge,
      style: {
        ...edge.style,
        opacity: connectedIds.has(edge.source as string) && connectedIds.has(edge.target as string) ? 0.9 : 0.04
      }
    }));
  }, [edges, connectedIds]);

  const selectedFile = useMemo(() => rawNodes.find((node) => node.id === selectedId) ?? null, [rawNodes, selectedId]);

  return (
    <section className="surface-card p-5 anim-slide-up">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dp-surface-2)]">
            <svg className="h-5 w-5 text-[var(--dp-text-2)]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
              <circle cx="6" cy="6" r="2.5" />
              <circle cx="6" cy="18" r="2.5" />
              <circle cx="18" cy="12" r="2.5" />
              <path d="M8.2 7.2 15.8 11M8.2 16.8 15.8 13" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--dp-text)]">Codebase Structure Graph</h2>
            <p className="text-xs text-[var(--dp-text-3)]">{status}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasLoaded && folders.length > 0 ? (
            <>
              <button
                className="w-fit rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-xs font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-accent)] hover:text-[var(--dp-accent)]"
                onClick={() => setExpandedFolders(new Set(folders))}
                type="button"
              >
                Expand all
              </button>
              <button
                className="w-fit rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-xs font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-accent)] hover:text-[var(--dp-accent)]"
                onClick={() => setExpandedFolders(new Set())}
                type="button"
              >
                Collapse all
              </button>
            </>
          ) : null}
          <button
            className="w-fit rounded-xl bg-[var(--dp-accent)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isLoading || !activeRepoId}
            onClick={loadGraph}
            type="button"
          >
            {isLoading ? "Loading..." : hasLoaded ? "Reload graph" : "Load graph"}
          </button>
        </div>
      </div>

      {!activeRepoId ? (
        <p className="mt-4 py-4 text-center text-sm text-[var(--dp-text-3)]">
          Select a specific repository above to graph its import structure.
        </p>
      ) : hasLoaded && rawNodes.length > 0 ? (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_260px]">
            <div className="h-[520px] overflow-hidden rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)]">
              <ReactFlow
                edges={displayEdges}
                fitView
                nodes={displayNodes}
                nodeTypes={nodeTypes}
                onEdgesChange={onEdgesChange}
                onNodeClick={handleNodeClick}
                onNodesChange={onNodesChange}
                onPaneClick={() => setSelectedId(null)}
                proOptions={{ hideAttribution: true }}
              >
                <Background color="var(--dp-border)" gap={20} variant={BackgroundVariant.Dots} />
                <Controls showInteractive={false} />
                <MiniMap
                  maskColor="rgba(0,0,0,0.08)"
                  nodeColor={(node) =>
                    node.data?.kind === "folder" ? colorForFolder(node.id, folders) : colorForFolder(node.data?.folder, folders)
                  }
                  pannable
                  zoomable
                />
                {selectedFile ? (
                  <Panel position="top-left">
                    <div className="anim-scale-in max-w-[240px] rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] p-3 text-xs shadow-lg">
                      <p
                        className="truncate font-semibold text-[var(--dp-text)]"
                        style={{ fontFamily: "var(--font-mono), monospace" }}
                        title={selectedFile.id}
                      >
                        {selectedFile.id}
                      </p>
                      <div className="mt-2 flex flex-col gap-1 text-[var(--dp-text-3)]">
                        <span>
                          {selectedFile.churn > 0 ? `${selectedFile.churn} recent changes` : "No recent change data"}
                        </span>
                        <span>
                          {selectedFile.topContributor ? `Mostly touched by ${selectedFile.topContributor}` : "No contributor data"}
                        </span>
                        <span>{inDegree.get(selectedFile.id) ?? 0} files depend on this</span>
                      </div>
                    </div>
                  </Panel>
                ) : null}
              </ReactFlow>
            </div>

            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--dp-text-3)]">
                  Most depended-upon
                </h3>
                <div className="mt-2 flex flex-col gap-1.5">
                  {mostDependedUpon.length === 0 ? (
                    <p className="text-xs text-[var(--dp-text-3)]">No internal dependents found.</p>
                  ) : (
                    mostDependedUpon.map((file, idx) => (
                      <button
                        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors duration-150 hover:bg-[var(--dp-surface-2)] ${
                          selectedId === file.id ? "bg-[var(--dp-surface-2)]" : ""
                        }`}
                        key={file.id}
                        onClick={() => focusFile(file.id, file.folder)}
                        type="button"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="w-3 shrink-0 text-[10px] text-[var(--dp-text-3)]">{idx + 1}</span>
                          <span
                            className="truncate text-[var(--dp-text)]"
                            style={{ fontFamily: "var(--font-mono), monospace" }}
                            title={file.id}
                          >
                            {file.label}
                          </span>
                        </span>
                        <span className="badge badge-info shrink-0">{file.dependents}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {circularEdgeCount > 0 ? (
                <div className="rounded-xl border border-[var(--dp-rose)] bg-[rgba(225,29,72,0.06)] p-3 text-xs text-[var(--dp-rose)]">
                  <span className="font-semibold">{circularEdgeCount} circular import{circularEdgeCount === 1 ? "" : "s"}</span>
                  <p className="mt-1 text-[var(--dp-text-2)]">
                    Shown as animated dashed red edges - two or more files import each other, directly or through a
                    chain.
                  </p>
                </div>
              ) : null}

              <div className="rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 text-[10px] text-[var(--dp-text-3)]">
                <p className="mb-1.5 font-semibold uppercase tracking-wide">Legend</p>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: "rgba(59,130,246,0.4)" }} />
                  <span>Low churn</span>
                  <span className="h-2 w-2 rounded-full" style={{ background: "rgba(217,119,6,0.4)" }} />
                  <span>Medium</span>
                  <span className="h-2 w-2 rounded-full" style={{ background: "rgba(225,29,72,0.45)" }} />
                  <span>High churn</span>
                </div>
                <p className="mt-1.5">Left border color = folder. Click a folder to expand/collapse it.</p>
              </div>
            </div>
          </div>
          <p className="mt-2 text-[10px] text-[var(--dp-text-3)]">
            Click a file to see who owns it and highlight its dependencies. Click a folder to expand or collapse it.
          </p>
        </>
      ) : null}
    </section>
  );
}

export function CodebaseGraph({ activeRepoId }: { activeRepoId: string | null }) {
  return (
    <ReactFlowProvider>
      <CodebaseGraphInner activeRepoId={activeRepoId} />
    </ReactFlowProvider>
  );
}
