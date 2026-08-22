"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dagre from "dagre";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  Position,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node
} from "reactflow";
import "reactflow/dist/style.css";

type GraphNode = { id: string; label: string; folder: string; language: string };
type GraphEdge = { source: string; target: string };
type GraphResponse = { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean; error?: string };

const folderPalette = ["#3b82f6", "#64748b", "#2563eb", "#0ea5e9", "#94a3b8", "#1d4ed8", "#475569", "#7dd3fc"];

const nodeWidth = 180;
const nodeHeight = 36;

function colorForFolder(folder: string, folders: string[]): string {
  const index = folders.indexOf(folder);
  return folderPalette[index % folderPalette.length];
}

function layoutGraph(nodes: Node[], edges: Edge[]): Node[] {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: "LR", nodesep: 28, ranksep: 90 });

  nodes.forEach((node) => dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight }));
  edges.forEach((edge) => dagreGraph.setEdge(edge.source, edge.target));

  dagre.layout(dagreGraph);

  return nodes.map((node) => {
    const { x, y } = dagreGraph.node(node.id);
    return {
      ...node,
      position: { x: x - nodeWidth / 2, y: y - nodeHeight / 2 },
      targetPosition: Position.Left,
      sourcePosition: Position.Right
    };
  });
}

export function CodebaseGraph({ activeRepoId }: { activeRepoId: string | null }) {
  const [status, setStatus] = useState("Load the graph to map how files import each other");
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [folders, setFolders] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<GraphNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  async function loadGraph() {
    if (!activeRepoId) {
      setStatus("Select a specific repository to graph.");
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

      const folderList = Array.from(new Set(data.nodes.map((node) => node.folder))).sort();
      setFolders(folderList);

      const rawNodes: Node[] = data.nodes.map((node) => ({
        id: node.id,
        data: { label: node.label, folder: node.folder, language: node.language, fullPath: node.id },
        position: { x: 0, y: 0 },
        style: {
          width: nodeWidth,
          fontSize: 11,
          padding: "6px 10px",
          borderRadius: 8,
          border: `1px solid ${colorForFolder(node.folder, folderList)}55`,
          background: `${colorForFolder(node.folder, folderList)}14`,
          color: "var(--dp-text)"
        }
      }));

      const rawEdges: Edge[] = data.edges.map((edge) => ({
        id: `${edge.source}=>${edge.target}`,
        source: edge.source,
        target: edge.target,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: "var(--dp-text-3)" },
        style: { stroke: "var(--dp-text-3)", strokeWidth: 1, opacity: 0.5 }
      }));

      setNodes(layoutGraph(rawNodes, rawEdges));
      setEdges(rawEdges);
      setHasLoaded(true);
      setStatus(
        data.nodes.length === 0
          ? "No JS/TS import relationships found"
          : `${data.nodes.length} files, ${data.edges.length} import edges${data.truncated ? " (truncated to keep it readable)" : ""}`
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to build the graph");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (activeRepoId) {
      loadGraph();
    } else {
      setHasLoaded(false);
      setStatus("Select a specific repository to graph its import structure.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRepoId]);

  const connectedIds = useMemo(() => {
    if (!selectedId) return null;
    const related = new Set<string>([selectedId]);
    for (const edge of edges) {
      if (edge.source === selectedId) related.add(edge.target);
      if (edge.target === selectedId) related.add(edge.source);
    }
    return related;
  }, [selectedId, edges]);

  const displayNodes = useMemo(() => {
    if (!connectedIds) return nodes;
    return nodes.map((node) => ({
      ...node,
      style: { ...node.style, opacity: connectedIds.has(node.id) ? 1 : 0.15 }
    }));
  }, [nodes, connectedIds]);

  const displayEdges = useMemo(() => {
    if (!connectedIds) return edges;
    return edges.map((edge) => ({
      ...edge,
      style: {
        ...edge.style,
        opacity: connectedIds.has(edge.source) && connectedIds.has(edge.target) ? 0.9 : 0.05
      }
    }));
  }, [edges, connectedIds]);

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedId((current) => (current === node.id ? null : node.id));
  }, []);

  return (
    <section className="glass-card p-5 anim-slide-up">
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
        <button
          className="w-fit rounded-xl bg-[var(--dp-accent)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isLoading || !activeRepoId}
          onClick={loadGraph}
          type="button"
        >
          {isLoading ? "Loading..." : hasLoaded ? "Reload graph" : "Load graph"}
        </button>
      </div>

      {!activeRepoId ? (
        <p className="mt-4 py-4 text-center text-sm text-[var(--dp-text-3)]">
          Select a specific repository above to graph its import structure.
        </p>
      ) : hasLoaded && nodes.length > 0 ? (
        <>
          <div className="mt-4 h-[480px] overflow-hidden rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)]">
            <ReactFlow
              edges={displayEdges}
              fitView
              nodes={displayNodes}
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
                nodeColor={(node) => colorForFolder((node.data as { folder: string }).folder, folders)}
                pannable
                zoomable
              />
            </ReactFlow>
          </div>
          <p className="mt-2 text-[10px] text-[var(--dp-text-3)]">
            Click a file to highlight what it imports and what imports it. Click the canvas to clear.
          </p>
        </>
      ) : null}
    </section>
  );
}
