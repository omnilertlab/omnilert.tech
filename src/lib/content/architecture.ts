import 'server-only';

/**
 * Server-generated SVG architecture diagram ([PUB-4]).
 *
 * The diagram is computed from `projects.architecture_json` ({nodes, edges,
 * summary}) and rendered by a pure function so the markup is deterministic and
 * testable without a browser. Every diagram is paired with an accessible
 * companion table in the page, because an SVG graph is unreadable to a screen
 * reader no matter how many `aria-label`s it carries.
 */

const NODE_WIDTH = 132;
const NODE_HEIGHT = 40;
const COLUMN_GAP = 44;
const ROW_GAP = 22;
const PADDING = 16;

export interface ArchitectureNode {
  readonly name: string;
  readonly column: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

export interface ArchitectureEdge {
  readonly from: string;
  readonly to: string;
  readonly label: string | null;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface ArchitectureLayout {
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly ArchitectureNode[];
  readonly edges: readonly ArchitectureEdge[];
}

/** 'query-planner' -> 'Query planner' for display, without touching the id. */
export function humanizeNodeName(name: string): string {
  const spaced = name.replace(/[-_]+/g, ' ').trim();
  if (spaced.length === 0) return name;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Lays the graph out in dependency columns: a node sits one column to the right
 * of its furthest predecessor, so edges always read left to right.
 *
 * Nodes that never appear in an edge, or that form a cycle, land in column 0 and
 * are still drawn — a missing arrow must never mean a missing box.
 */
export function layoutArchitecture(nodes: readonly string[], edges: readonly { from: string; to: string; label?: string | undefined }[]): ArchitectureLayout {
  const uniqueNodes = [...new Set(nodes.filter((node) => node.length > 0))];
  const known = new Set(uniqueNodes);
  const validEdges = edges.filter((edge) => known.has(edge.from) && known.has(edge.to));

  const column = new Map<string, number>();
  for (const node of uniqueNodes) column.set(node, 0);
  // Longest-path relaxation, capped at the node count so a cycle cannot spin.
  for (let pass = 0; pass < uniqueNodes.length; pass += 1) {
    let changed = false;
    for (const edge of validEdges) {
      const fromColumn = column.get(edge.from) ?? 0;
      const toColumn = column.get(edge.to) ?? 0;
      if (toColumn <= fromColumn) {
        column.set(edge.to, fromColumn + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const byColumn = new Map<number, string[]>();
  for (const node of uniqueNodes) {
    const index = column.get(node) ?? 0;
    const bucket = byColumn.get(index);
    if (bucket) bucket.push(node);
    else byColumn.set(index, [node]);
  }

  const columns = [...byColumn.keys()].sort((a, b) => a - b);
  const rows = Math.max(1, ...[...byColumn.values()].map((bucket) => bucket.length));
  const width = PADDING * 2 + columns.length * NODE_WIDTH + Math.max(0, columns.length - 1) * COLUMN_GAP;
  const height = PADDING * 2 + rows * NODE_HEIGHT + Math.max(0, rows - 1) * ROW_GAP;

  const positioned = new Map<string, ArchitectureNode>();
  const rendered: ArchitectureNode[] = [];
  for (const columnIndex of columns) {
    const bucket = byColumn.get(columnIndex) ?? [];
    bucket.forEach((node, rowIndex) => {
      const entry: ArchitectureNode = {
        name: node,
        column: columnIndex,
        row: rowIndex,
        x: PADDING + columnIndex * (NODE_WIDTH + COLUMN_GAP),
        y: PADDING + rowIndex * (NODE_HEIGHT + ROW_GAP),
        label: humanizeNodeName(node),
      };
      positioned.set(node, entry);
      rendered.push(entry);
    });
  }

  const renderedEdges: ArchitectureEdge[] = [];
  for (const edge of validEdges) {
    const from = positioned.get(edge.from);
    const to = positioned.get(edge.to);
    if (!from || !to) continue;
    renderedEdges.push({
      from: edge.from,
      to: edge.to,
      label: edge.label ?? null,
      x1: from.x + NODE_WIDTH,
      y1: from.y + NODE_HEIGHT / 2,
      x2: to.x,
      y2: to.y + NODE_HEIGHT / 2,
    });
  }

  return { width, height, nodes: rendered, edges: renderedEdges };
}

/** Renders the layout as a self-contained SVG document fragment. */
export function renderArchitectureSvg(layout: ArchitectureLayout, title: string): string {
  const parts: string[] = [];
  parts.push(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
      String(layout.width) +
      ' ' +
      String(layout.height) +
      '" width="' +
      String(layout.width) +
      '" height="' +
      String(layout.height) +
      '" role="img" aria-label="' +
      escapeXml(title) +
      '">',
  );
  parts.push('<defs><marker id="foundry-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" /></marker></defs>');

  for (const edge of layout.edges) {
    const middleX = (edge.x1 + edge.x2) / 2;
    parts.push(
      '<path d="M ' +
        String(edge.x1) +
        ' ' +
        String(edge.y1) +
        ' C ' +
        String(middleX) +
        ' ' +
        String(edge.y1) +
        ', ' +
        String(middleX) +
        ' ' +
        String(edge.y2) +
        ', ' +
        String(edge.x2) +
        ' ' +
        String(edge.y2) +
        '" fill="none" stroke="currentColor" stroke-width="1.25" marker-end="url(#foundry-arrow)" />',
    );
    if (edge.label !== null) {
      parts.push(
        '<text x="' +
          String(middleX) +
          '" y="' +
          String((edge.y1 + edge.y2) / 2 - 4) +
          '" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.7">' +
          escapeXml(edge.label) +
          '</text>',
      );
    }
  }

  for (const node of layout.nodes) {
    parts.push(
      '<rect x="' +
        String(node.x) +
        '" y="' +
        String(node.y) +
        '" width="' +
        String(NODE_WIDTH) +
        '" height="' +
        String(NODE_HEIGHT) +
        '" rx="4" fill="none" stroke="currentColor" stroke-width="1.25" />',
    );
    parts.push(
      '<text x="' +
        String(node.x + NODE_WIDTH / 2) +
        '" y="' +
        String(node.y + NODE_HEIGHT / 2 + 4) +
        '" text-anchor="middle" font-size="11" fill="currentColor">' +
        escapeXml(node.label) +
        '</text>',
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

/** Minimal XML escaping: node names come from the database, not from code. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
