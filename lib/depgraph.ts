export type DepGraphNode = {
  id: string;
  label: string;
  folder: string;
  language: string;
};

export type DepGraphEdge = {
  source: string;
  target: string;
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
export function buildDependencyGraph(
  allPaths: string[],
  filesWithContent: { path: string; content: string }[],
  truncated: boolean,
  aliases: PathAlias[] = []
): DepGraph {
  const knownPaths = new Set(allPaths);
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();
  const edges: DepGraphEdge[] = [];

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
        edges.push({ source: file.path, target: resolved });
      }
    }
  }

  const nodes: DepGraphNode[] = Array.from(nodeIds).map((id) => ({
    id,
    label: id.slice(id.lastIndexOf("/") + 1),
    folder: topFolder(id),
    language: languageForPath(id)
  }));

  return { nodes, edges, truncated };
}
