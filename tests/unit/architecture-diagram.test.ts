/**
 * Pure unit proof for the architecture diagram ([PUB-4]).
 *
 * The page renders whatever `layoutArchitecture` returns, so this suite owns the
 * contract: dependency columns, stable geometry, XML-safe labels and the
 * companion-table rows that make the graph accessible.
 */
import { describe, expect, it } from 'vitest';
import {
  escapeXml,
  humanizeNodeName,
  layoutArchitecture,
  renderArchitectureSvg,
} from '@/lib/content/architecture';

const EDGES = [
  { from: 'producer', to: 'log', label: 'append' },
  { from: 'log', to: 'scheduler', label: 'lease' },
  { from: 'scheduler', to: 'worker', label: 'dispatch' },
];

describe('PUB-4: architecture layout', () => {
  it('places each node one column right of its furthest predecessor', () => {
    const layout = layoutArchitecture(['producer', 'log', 'scheduler', 'worker'], EDGES);
    const column = new Map(layout.nodes.map((node) => [node.name, node.column]));
    expect(column.get('producer')).toBe(0);
    expect(column.get('log')).toBe(1);
    expect(column.get('scheduler')).toBe(2);
    expect(column.get('worker')).toBe(3);
  });

  it('keeps every declared node even when it has no edge', () => {
    const layout = layoutArchitecture(['a', 'b', 'orphan'], [{ from: 'a', to: 'b' }]);
    expect(layout.nodes.map((node) => node.name).sort()).toEqual(['a', 'b', 'orphan']);
    expect(layout.nodes.find((node) => node.name === 'orphan')?.column).toBe(0);
  });

  it('ignores an edge that names a node the diagram does not declare', () => {
    const layout = layoutArchitecture(['a', 'b'], [{ from: 'a', to: 'ghost' }]);
    expect(layout.edges).toHaveLength(0);
    expect(layout.nodes).toHaveLength(2);
  });

  it('terminates on a cycle instead of looping forever', () => {
    const layout = layoutArchitecture(['a', 'b', 'c'], [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' },
    ]);
    expect(layout.nodes).toHaveLength(3);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it('produces non-overlapping boxes', () => {
    const layout = layoutArchitecture(['a', 'b', 'c'], [
      { from: 'a', to: 'b' },
      { from: 'a', to: 'c' },
    ]);
    const seen = new Set<string>();
    for (const node of layout.nodes) {
      const box = node.x + ':' + node.y;
      expect(seen.has(box), 'two nodes share a position').toBe(false);
      seen.add(box);
    }
  });

  it('draws one arrow per edge, left to right', () => {
    const layout = layoutArchitecture(['producer', 'log', 'scheduler', 'worker'], EDGES);
    expect(layout.edges).toHaveLength(3);
    for (const edge of layout.edges) expect(edge.x2).toBeGreaterThan(edge.x1);
  });

  it('humanizes node ids without destroying them', () => {
    expect(humanizeNodeName('query-planner')).toBe('Query planner');
    expect(humanizeNodeName('immutable_pages')).toBe('Immutable pages');
    expect(humanizeNodeName('')).toBe('');
  });

  it('escapes XML so a hostile node name cannot break the svg', () => {
    expect(escapeXml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapeXml('a & b')).toBe('a &amp; b');
    expect(escapeXml('"quoted"')).toBe('&quot;quoted&quot;');
  });

  it('renders a self-contained svg with an accessible title', () => {
    const layout = layoutArchitecture(['producer', 'log'], [{ from: 'producer', to: 'log', label: 'append' }]);
    const svg = renderArchitectureSvg(layout, 'Data flow for <Test>');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('Data flow for &lt;Test&gt;');
    expect(svg).not.toContain('<script>');
    // One rect per node.
    expect(svg.match(/<rect /g)?.length, "one box per node").toBe(2);
    // One connector per edge; the arrowhead <marker> carries a static path too, so
    // count only the connectors, which are the ones drawn with the arrow marker.
    const connectors = svg.match(/marker-end="url\(#foundry-arrow\)"/g)?.length ?? 0;
    expect(connectors, "one arrow per edge").toBe(1);
  });

  it('renders an empty diagram as a valid svg rather than throwing', () => {
    const layout = layoutArchitecture([], []);
    const svg = renderArchitectureSvg(layout, 'Empty');
    expect(layout.nodes).toHaveLength(0);
    expect(svg).toContain('</svg>');
  });
});