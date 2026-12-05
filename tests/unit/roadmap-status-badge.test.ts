import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { RoadmapStatusBadge } from '@/components/ui/roadmap-status-badge';

/**
 * AD-80 (D7): status semantics are monochrome — every badge tone renders the
 * same hairline + Ash treatment, so the "warning" tone is carried by the
 * label and the single paused icon, not by a warning colour class.
 */
describe('RoadmapStatusBadge', () => {
  beforeEach(() => {
    (globalThis as unknown as { React?: unknown }).React = React;
  });

  it('gives a paused item one icon and the monochrome tone', () => {
    const html = renderToStaticMarkup(createElement(RoadmapStatusBadge, { status: 'paused' }));
    expect(html).toContain('paused');
    expect(html.match(/<svg/g)?.length ?? 0).toBe(1);
    expect(html).toContain('text-muted-foreground');
    expect(html).not.toContain('text-status-warn');
  });

  it('renders every status with exactly one icon and its label', () => {
    for (const [status, label] of [
      ['in_progress', 'in progress'],
      ['shipped', 'shipped'],
      ['cancelled', 'cancelled'],
      ['planned', 'planned'],
    ] as const) {
      const html = renderToStaticMarkup(createElement(RoadmapStatusBadge, { status }));
      expect(html).toContain(label);
      expect(html.match(/<svg/g)?.length ?? 0, status).toBe(1);
    }
  });

  it('falls back to the planned rendering for an unknown status', () => {
    const html = renderToStaticMarkup(createElement(RoadmapStatusBadge, { status: 'not-a-status' }));
    expect(html).toContain('not-a-status');
    expect(html.match(/<svg/g)?.length ?? 0).toBe(1);
  });
});
