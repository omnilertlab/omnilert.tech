import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectLedger, type LedgerProject } from '@/components/project-ledger';

function project(overrides: Partial<LedgerProject> = {}): LedgerProject {
  return {
    slug: 'omnilert-lab',
    name: 'OmniLertLab',
    tagline: 'The platform behind this site.',
    status: 'in_development',
    stack: ['Next.js', 'TypeScript'],
    contentOrigin: 'manual',
    githubSyncedAt: null,
    links: [],
    ...overrides,
  };
}

describe('ProjectLedger', () => {
  beforeEach(() => {
    (globalThis as unknown as { React?: unknown }).React = React;
  });

  it('renders source links without claiming unsupported popularity, uptime or health', () => {
    const html = renderToStaticMarkup(createElement(ProjectLedger, {
      projects: [project({
        links: [{ label: 'Repository', href: 'https://github.com/omnilertlab/omnilert.tech', kind: 'repo' }],
      })],
    }));

    expect(html).toContain('href="/projects/omnilert-lab"');
    expect(html).toContain('href="https://github.com/omnilertlab/omnilert.tech"');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).toContain('Source available');
    expect(html).not.toMatch(/Stars|Uptime|Health grade|Commits \/ 30d/i);
  });

  it('shows the last successful GitHub sync only when provenance provides one', () => {
    const html = renderToStaticMarkup(createElement(ProjectLedger, {
      projects: [project({
        contentOrigin: 'github',
        githubSyncedAt: new Date('2026-11-27T12:00:00.000Z'),
      })],
    }));

    expect(html).toContain('GitHub source synced 27 Nov 2026');
  });

  it('uses a direct empty state instead of inventing a project', () => {
    const html = renderToStaticMarkup(createElement(ProjectLedger, { projects: [] }));

    expect(html).toContain('No public work is published yet.');
    expect(html).not.toContain('<article');
  });
});
