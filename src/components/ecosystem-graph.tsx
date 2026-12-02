"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface GraphNode {
  slug: string;
  name: string;
}

export interface GraphEdge {
  fromSlug: string;
  toSlug: string;
  fromName: string;
  toName: string;
  kind: string;
  label: string;
}

const WIDTH = 720;
const HEIGHT = 460;

export function EcosystemGraph({ nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] }) {
  const [active, setActive] = useState<string | null>(null);

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const centreX = WIDTH / 2;
    const centreY = HEIGHT / 2;
    const radius = Math.min(WIDTH, HEIGHT) / 2 - 80;
    nodes.forEach((node, index) => {
      const angle = (index / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      map.set(node.slug, { x: centreX + Math.cos(angle) * radius, y: centreY + Math.sin(angle) * radius });
    });
    return map;
  }, [nodes]);

  const highlighted = (edge: GraphEdge) => active !== null && (edge.fromSlug === active || edge.toSlug === active);

  return (
    <div className="grid gap-8 md:grid-cols-12">
      <div className="min-w-0 md:col-span-7">
        <div
          className="scroll-region overflow-x-auto"
          role="region"
          aria-label="Scrollable project dependency graph"
          tabIndex={0}
        >
          <svg
            viewBox={"0 0 " + WIDTH + " " + HEIGHT}
            role="img"
            aria-label="Project dependency graph"
            className="w-full min-w-graph rounded border border-line bg-surface lg:min-w-0"
          >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const from = positions.get(edge.fromSlug);
            const to = positions.get(edge.toSlug);
            if (!from || !to) return null;
            return (
              <line
                key={edge.fromSlug + edge.toSlug + edge.kind}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="currentColor"
                strokeWidth={highlighted(edge) ? 2 : 1}
                opacity={active === null ? 0.25 : highlighted(edge) ? 0.9 : 0.08}
                markerEnd="url(#arrow)"
                className="text-muted"
              />
            );
          })}
          {nodes.map((node) => {
            const position = positions.get(node.slug);
            if (!position) return null;
            const isActive = active === node.slug;
            return (
              <g key={node.slug} transform={"translate(" + position.x + " " + position.y + ")"}>
                <circle r={isActive ? 7 : 5} className={cn("fill-current", isActive ? "text-ink" : "text-accent")} />
                <text
                  y={-12}
                  textAnchor="middle"
                  className="fill-current text-ink"
                  fontSize={16}
                >
                  {node.name}
                </text>
              </g>
            );
          })}
          </svg>
        </div>
        <p className="mt-3 text-base leading-7 text-muted">
          Scroll the graph horizontally on small screens. Select a project in the table to highlight its edges.
        </p>
      </div>

      <div className="md:col-span-5">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Project relationships</caption>
          <thead className="text-left">
            <tr>
              <th scope="col" className="border-b border-line py-2 font-medium text-ink">Project</th>
              <th scope="col" className="border-b border-line py-2 font-medium text-ink">Relationship</th>
              <th scope="col" className="border-b border-line py-2 font-medium text-ink">Related</th>
            </tr>
          </thead>
          <tbody>
            {edges.map((edge) => (
              <tr
                key={edge.fromSlug + edge.toSlug + edge.kind}
                onMouseEnter={() => setActive(edge.fromSlug)}
                onMouseLeave={() => setActive(null)}
                className={cn("transition-colors", highlighted(edge) && "bg-surface")}
              >
                <th scope="row" className="border-b border-line py-2 text-left font-normal">
                  <button
                    type="button"
                    onClick={() => setActive(active === edge.fromSlug ? null : edge.fromSlug)}
                    onFocus={() => setActive(edge.fromSlug)}
                    onBlur={() => setActive(null)}
                    className="inline-flex min-h-11 items-center text-ink underline-offset-4 hover:underline"
                  >
                    {edge.fromName}
                  </button>
                </th>
                <td className="border-b border-line py-2 text-muted">{edge.label}</td>
                <td className="border-b border-line py-2">
                  <Link href={"/projects/" + edge.toSlug} className="text-ink hover:underline">{edge.toName}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
