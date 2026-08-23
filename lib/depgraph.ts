export type DepGraphNode = {
  id: string;
  label: string;
  folder: string;
  language: string;
};

export type DepGraphEdge = {
  source: string;
  target: string;
  circular: boolean;
};

export type DepGraph = {
  nodes: DepGraphNode[];
  edges: DepGraphEdge[];
  truncated: boolean;
};

export const parseableExtensions = new Set([".ts", ".tsx", ".js", ".jsx"]);
const resolvableExtensions = [".ts", ".tsx", ".js", ".jsx", ".json"];
export const ignoredDirectories = new Set([".git", ".next", "node_modules", "dist", "build", "coverage", ".cache"]);
export const maxGraphFiles = 300;
export const maxGraphFileBytes = 200 * 1024;

function extensionOf(filePath: string): string {
  const dot = filePath.lastIndexOf(".");
  return dot === -1 ? "" : filePath.slice(dot);
}

function topFolder(filePath: string): string {
  const slash = filePath.indexOf("/");
  return slash === -1 ? "root" : filePath.slice(0, slash);
}

function languageForPath(filePath: string): string {
  const ext = extensionOf(filePath);
  if (ext === ".ts" || ext === ".tsx") return "typescript";
  if (ext === ".js" || ext === ".jsx") return "javascript";
  return "other";
}

// Bounded [^'";]{0,300} instead of [\s\S]*? avoids pathological backtracking on large files.
const FROM_IMPORT_RE = /\b(?:import|export)\b[^'";]{0,300}\bfrom\s*["']([^"']+)["']/g;
const BARE_IMPORT_RE = /\bimport\s*["']([^"']+)["']/g;
const REQUIRE_RE = /\brequire\(\s*["']([^"']+)["']\s*\)/g;
const DYNAMIC_IMPORT_RE = /\bimport\(\s*["']([^"']+)["']\s*\)/g;

function extractSpecifiers(content: string): string[] {
  const specifiers = new Set<string>();

  for (const re of [FROM_IMPORT_RE, BARE_IMPORT_RE, REQUIRE_RE, DYNAMIC_IMPORT_RE]) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(content))) {
      specifiers.add(match[1]);
    }
  }

  return Array.from(specifiers);
}

function normalizeJoin(fromDir: string, specifier: string): string {
  const segments = (fromDir ? `${fromDir}/${specifier}` : specifier).split("/");
  const stack: string[] = [];

  for (const segment of segments) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") stack.pop();
    else stack.push(segment);
  }

  return stack.join("/");
}

export type PathAlias = { prefix: string; target: string };

/**
 * Parses the `compilerOptions.paths` map from a tsconfig.json/jsconfig.json's raw
 * content into simple prefix rewrites, e.g. `"@/*": ["./*"]` -> `{ prefix: "@/", target: "" }`.
 * Only single-target, trailing-wildcard entries are supported (the common case).
 */
export function parsePathAliases(configContent: string): PathAlias[] {
  try {
    // Strip //- and /*-style comments without touching "/*"-like substrings inside
    // string literals (tsconfig path values such as "@/*" or "**/*.ts" contain these).
    const withoutComments = configContent
      .replace(/"(?:\\.|[^"\\])*"|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g, (match, comment) => (comment ? "" : match))
      .replace(/,(\s*[}\]])/g, "$1");
    const parsed = JSON.parse(withoutComments) as {
      compilerOptions?: { paths?: Record<string, string[]> };
    };
    const paths = parsed.compilerOptions?.paths ?? {};
    const aliases: PathAlias[] = [];

    for (const [key, targets] of Object.entries(paths)) {
      const target = targets[0];
      if (!key.endsWith("/*") || !target?.endsWith("/*")) continue;
      aliases.push({
        prefix: key.slice(0, -1),
        target: normalizeJoin("", target.slice(0, -2))
      });
    }

    return aliases;
  } catch {
    return [];
  }
}

function resolveSpecifier(
  fromFile: string,
  specifier: string,
  knownPaths: Set<string>,
  aliases: PathAlias[]
): string | null {
  let base: string;
  const alias = aliases.find((candidate) => specifier.startsWith(candidate.prefix));

  if (alias) {
    const rest = specifier.slice(alias.prefix.length);
    base = normalizeJoin(alias.target, rest);
  } else if (specifier.startsWith(".")) {
    const lastSlash = fromFile.lastIndexOf("/");
    const fromDir = lastSlash === -1 ? "" : fromFile.slice(0, lastSlash);
    base = normalizeJoin(fromDir, specifier);
  } else {
    return null;
  }

  if (knownPaths.has(base)) return base;

  for (const ext of resolvableExtensions) {
    if (knownPaths.has(base + ext)) return base + ext;
  }

  for (const ext of resolvableExtensions) {
    const indexPath = `${base}/index${ext}`;
    if (knownPaths.has(indexPath)) return indexPath;
  }

  return null;
}

/**
 * Builds a file-level import graph. `allPaths` is the full repo file listing
 * (cheap - used only for resolving relative imports to real paths); `filesWithContent`
 * is the subset actually fetched and parsed for import statements.
 */
/**
 * Tarjan's SCC algorithm. Two files are in the same strongly-connected
 * component iff each can reach the other by following imports - i.e. iff
 * they sit on a shared import cycle. Marking every edge whose endpoints
 * share a (size > 1) component correctly flags ALL edges participating in
 * ANY cycle, not just the single "closing" edge a naive DFS back-edge check
 * would catch.
 */
function findStronglyConnectedComponents(nodeIds: string[], adjacency: Map<string, string[]>): Map<string, number> {
  let counter = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const componentOf = new Map<string, number>();
  let componentCount = 0;

  function strongConnect(v: string) {
    indices.set(v, counter);
    lowlink.set(v, counter);
    counter += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adjacency.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component = componentCount++;
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        componentOf.set(w, component);
      } while (w !== v);
    }
  }

  for (const id of nodeIds) {
    if (!indices.has(id)) strongConnect(id);
  }

  return componentOf;
}

function findCircularEdgeKeys(nodeIds: string[], edges: { source: string; target: string }[]): Set<string> {
  const adjacency = new Map<string, string[]>();
  for (const id of nodeIds) adjacency.set(id, []);
  for (const edge of edges) adjacency.get(edge.source)?.push(edge.target);

  const componentOf = findStronglyConnectedComponents(nodeIds, adjacency);
  const componentSize = new Map<number, number>();
  for (const component of componentOf.values()) {
    componentSize.set(component, (componentSize.get(component) ?? 0) + 1);
  }

  const circular = new Set<string>();
  for (const edge of edges) {
    const sourceComponent = componentOf.get(edge.source);
    const targetComponent = componentOf.get(edge.target);
    if (
      sourceComponent !== undefined &&
      sourceComponent === targetComponent &&
      (componentSize.get(sourceComponent) ?? 0) > 1
    ) {
      circular.add(`${edge.source}=>${edge.target}`);
    }
  }

  return circular;
}

export function buildDependencyGraph(
  allPaths: string[],
  filesWithContent: { path: string; content: string }[],
  truncated: boolean,
  aliases: PathAlias[] = []
): DepGraph {
  const knownPaths = new Set(allPaths);
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();
  const rawEdges: { source: string; target: string }[] = [];

  for (const file of filesWithContent) {
    if (!parseableExtensions.has(extensionOf(file.path))) continue;
    nodeIds.add(file.path);

    for (const specifier of extractSpecifiers(file.content)) {
      const resolved = resolveSpecifier(file.path, specifier, knownPaths, aliases);
      if (!resolved || resolved === file.path) continue;

      nodeIds.add(resolved);
      const key = `${file.path}=>${resolved}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        rawEdges.push({ source: file.path, target: resolved });
      }
    }
  }

  const nodeIdList = Array.from(nodeIds);
  const circularKeys = findCircularEdgeKeys(nodeIdList, rawEdges);
  const edges: DepGraphEdge[] = rawEdges.map((edge) => ({
    ...edge,
    circular: circularKeys.has(`${edge.source}=>${edge.target}`)
  }));

  const nodes: DepGraphNode[] = nodeIdList.map((id) => ({
    id,
    label: id.slice(id.lastIndexOf("/") + 1),
    folder: topFolder(id),
    language: languageForPath(id)
  }));

  return { nodes, edges, truncated };
}

export type ClusteredNode<T extends { id: string; folder: string }> =
  | { kind: "folder"; id: string; fileCount: number }
  | { kind: "file"; id: string; folder: string; file: T };

export type ClusteredEdge = { source: string; target: string; circular: boolean; weight: number };

/**
 * Collapses a file-level graph down to one node per folder, except folders in
 * `expandedFolders`, whose individual files are shown instead. Edges are
 * re-targeted to whichever granularity each endpoint is currently shown at
 * and merged (summing weight, OR-ing circular) when that collapses multiple
 * underlying edges onto the same visible pair.
 */
export function aggregateByFolder<T extends { id: string; folder: string }>(
  nodes: T[],
  edges: DepGraphEdge[],
  expandedFolders: ReadonlySet<string>
): { nodes: ClusteredNode<T>[]; edges: ClusteredEdge[] } {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const folderFileCount = new Map<string, number>();
  for (const node of nodes) {
    folderFileCount.set(node.folder, (folderFileCount.get(node.folder) ?? 0) + 1);
  }

  function visibleId(node: T): string {
    return expandedFolders.has(node.folder) ? node.id : node.folder;
  }

  const clusteredNodes: ClusteredNode<T>[] = [];
  const addedFolders = new Set<string>();

  for (const node of nodes) {
    if (expandedFolders.has(node.folder)) {
      clusteredNodes.push({ kind: "file", id: node.id, folder: node.folder, file: node });
    } else if (!addedFolders.has(node.folder)) {
      addedFolders.add(node.folder);
      clusteredNodes.push({
        kind: "folder",
        id: node.folder,
        fileCount: folderFileCount.get(node.folder) ?? 0
      });
    }
  }

  const merged = new Map<string, ClusteredEdge>();
  for (const edge of edges) {
    const sourceNode = nodeById.get(edge.source);
    const targetNode = nodeById.get(edge.target);
    if (!sourceNode || !targetNode) continue;

    const source = visibleId(sourceNode);
    const target = visibleId(targetNode);
    if (source === target) continue;

    const key = `${source}=>${target}`;
    const existing = merged.get(key);
    if (existing) {
      existing.weight += 1;
      existing.circular = existing.circular || edge.circular;
    } else {
      merged.set(key, { source, target, circular: edge.circular, weight: 1 });
    }
  }

  return { nodes: clusteredNodes, edges: Array.from(merged.values()) };
}
