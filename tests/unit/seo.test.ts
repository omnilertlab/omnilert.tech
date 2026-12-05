import { describe, expect, it } from 'vitest';
import type { StudioProfile } from '@/lib/content/studio';
import { socialLinksSchema } from '@/lib/content/schemas';
import { STUDIO_PROFILE } from '@/lib/seed/studio-profile';
import {
  buildRootMetadata,
  buildSiteGraph,
  buildWebPage,
  buildRobots,
  resolvePublicBaseUrl,
  repositoryBelongsToFounderProfile,
  serializeJsonLd,
} from '@/lib/seo';

const BASE_URL = 'https://studio.example.test';
const studio: StudioProfile = {
  id: 'settings',
  studioName: 'Configured Studio',
  studioShortName: 'Configured',
  legalEntityName: 'Configured Studio LLC',
  tagline: 'Useful software, documented decisions.',
  heroHeadline: 'Software by the founder.',
  heroSubheadline: 'A founder-led engineering workspace.',
  primaryDomain: 'primary-domain.example',
  supportEmail: 'hello@studio.example.test',
  accentHex: '#123456',
  locale: 'en-US',
  policyVersion: '1.0',
  policyEffectiveDate: '2026-11-28',
  socialLinks: [
    { label: 'GitHub', url: 'https://github.com/founder', kind: 'github' },
    { label: 'Relative', url: '/not-a-profile' },
  ],
  featureFlags: { publicSiteEnabled: true },
  seoDefaults: {
    title: 'Configured Studio — founder-led software',
    titleTemplate: '%s | Configured Studio',
    description: 'A configured description from site settings.',
    keywords: ['founder-led software', 'TypeScript'],
    twitterCard: 'summary_large_image',
    twitterHandle: '@configured',
    ogImage: '/configured-og.png',
    ogImageAlt: 'Configured Studio social card',
  },
  founderName: 'Mehrshad Hamavandy',
  founderRole: 'Founder & software developer',
  founderBio: 'Builds the studio platform and documents its engineering decisions.',
  founderProfileUrl: 'https://github.com/omnilertlab',
  founderSameAs: ['https://www.linkedin.com/in/mehrshud', 'https://github.com/omnilertlab'],
};

function nodeOfType(graph: ReturnType<typeof buildSiteGraph>, type: string): Record<string, unknown> {
  const node = graph['@graph'].find((entry) => entry['@type'] === type);
  expect(node, type).toBeDefined();
  return node as Record<string, unknown>;
}

describe('root SEO metadata', () => {
  it('uses configured branding, APP_BASE_URL, founder authorship and configured keywords', () => {
    const metadata = buildRootMetadata(studio, BASE_URL);

    expect(metadata.metadataBase?.toString()).toBe(BASE_URL + '/');
    expect(metadata.title).toEqual({
      default: 'Configured Studio — founder-led software',
      template: '%s | Configured Studio',
    });
    expect(metadata.description).toBe('A configured description from site settings.');
    expect(metadata.alternates?.canonical).toBe('./');
    expect(metadata.keywords).toEqual(['founder-led software', 'TypeScript']);
    expect(metadata.creator).toBe('Mehrshad Hamavandy');
    expect(metadata.authors).toEqual([{ name: 'Mehrshad Hamavandy', url: 'https://github.com/omnilertlab' }]);
    expect(metadata.openGraph).toMatchObject({
      type: 'website',
      url: './',
      siteName: 'Configured Studio',
      title: 'Configured Studio — founder-led software',
      description: 'A configured description from site settings.',
      locale: 'en-US',
    });
    expect(metadata.twitter).toMatchObject({
      card: 'summary_large_image',
      title: 'Configured Studio — founder-led software',
      description: 'A configured description from site settings.',
    });
    expect(metadata.robots).toBeUndefined();
  });

  it('honors an explicit noindex setting', () => {
    const metadata = buildRootMetadata({ ...studio, seoDefaults: { ...studio.seoDefaults, noindex: true } }, BASE_URL);
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });

  it('advertises the release feed only while releases are enabled', () => {
    expect(buildRootMetadata(studio, BASE_URL).alternates?.types).toHaveProperty('application/rss+xml', '/changelog.xml');
    const disabled = buildRootMetadata({
      ...studio,
      featureFlags: { ...studio.featureFlags, releasesEnabled: false },
    }, BASE_URL);
    expect(disabled.alternates).toEqual({ canonical: './' });
  });

  it('returns minimal non-indexable metadata while the public site is disabled', () => {
    const metadata = buildRootMetadata({
      ...studio,
      featureFlags: { ...studio.featureFlags, publicSiteEnabled: false },
    }, BASE_URL);
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect(metadata.openGraph).toBeUndefined();
    expect(metadata.twitter).toBeUndefined();
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.authors).toBeUndefined();
    expect(metadata.description).toBeUndefined();
  });
});

describe('founder repository attribution', () => {
  it('accepts only HTTPS repositories in the founder profile namespace', () => {
    expect(repositoryBelongsToFounderProfile('https://github.com/omnilertlab/omnilertlab', studio.founderProfileUrl)).toBe(true);
    expect(repositoryBelongsToFounderProfile('https://github.com/other/project', studio.founderProfileUrl)).toBe(false);
    expect(repositoryBelongsToFounderProfile('http://github.com/omnilertlab/project', studio.founderProfileUrl)).toBe(false);
    expect(repositoryBelongsToFounderProfile('not a URL', studio.founderProfileUrl)).toBe(false);
    expect(repositoryBelongsToFounderProfile(undefined, studio.founderProfileUrl)).toBe(false);
  });
});

describe('public origin resolution', () => {
  it('prefers an explicitly configured deployment origin', () => {
    expect(resolvePublicBaseUrl(studio, BASE_URL, 'production')).toBe(BASE_URL);
  });

  it('uses the configured primary domain when no deployment origin is set', () => {
    expect(resolvePublicBaseUrl(studio, undefined, 'production')).toBe('https://primary-domain.example/');
  });

  it('keeps a local origin for development and tests', () => {
    expect(resolvePublicBaseUrl(studio, undefined, 'development')).toBe('http://localhost:3000/');
    expect(resolvePublicBaseUrl(studio, undefined, 'test')).toBe('http://localhost:3000/');
  });
});

describe('truthful structured data', () => {
  it('links the founder ProfilePage, Organization and WebSite without inventing credentials or history', () => {
    const graph = buildSiteGraph(studio, BASE_URL);
    const person = nodeOfType(graph, 'Person');
    const profile = nodeOfType(graph, 'ProfilePage');
    const organization = nodeOfType(graph, 'Organization');
    const website = nodeOfType(graph, 'WebSite');

    expect(person).toMatchObject({
      name: 'Mehrshad Hamavandy',
      jobTitle: 'Founder & software developer',
      description: studio.founderBio,
      // AD-84: the Person's canonical URL is the /about profile page, not an
      // external profile; sameAs carries the two verified profiles.
      url: BASE_URL + '/about',
      sameAs: ['https://www.linkedin.com/in/mehrshud', 'https://github.com/omnilertlab'],
      worksFor: { '@id': BASE_URL + '/#organization' },
      knowsAbout: [
        'Full-stack software development',
        'Cisco wireless and security',
        'Developer APIs',
        'Model Context Protocol (MCP) servers',
        'Apify Actors',
        'Minecraft and FiveM game-server software',
      ],
    });
    expect(profile).toMatchObject({
      url: BASE_URL + '/about',
      mainEntity: { '@id': person['@id'] },
    });
    expect(organization).toMatchObject({
      name: 'Configured Studio',
      legalName: 'Configured Studio LLC',
      url: BASE_URL + '/',
      founder: { '@id': person['@id'] },
    });
    expect(organization.sameAs).toEqual(['https://github.com/founder']);
    expect(website).toMatchObject({
      name: 'Configured Studio',
      url: BASE_URL + '/',
      publisher: { '@id': organization['@id'] },
    });

    for (const node of [person, profile, organization, website]) {
      for (const fabricated of ['award', 'awards', 'client', 'clients', 'aggregateRating', 'ratingValue', 'employer', 'foundingDate', 'image', 'portrait']) {
        expect(node).not.toHaveProperty(fabricated);
      }
    }
  });

  it('builds an absolute WebPage connected to the site and organization', () => {
    const page = buildWebPage(studio, BASE_URL, {
      path: '/projects/public-project',
      name: 'Public project',
      description: 'A real public project.',
    });

    expect(page).toMatchObject({
      '@type': 'WebPage',
      '@id': BASE_URL + '/projects/public-project',
      url: BASE_URL + '/projects/public-project',
      name: 'Public project',
      description: 'A real public project.',
      isPartOf: { '@id': BASE_URL + '/#website' },
      about: { '@id': BASE_URL + '/#organization' },
    });
  });

  it('escapes script-closing HTML, ampersands and JavaScript line separators before injection', () => {
    const payload = {
      value: '</script><script>alert("x")</script>&\u2028\u2029',
    };
    const serialized = serializeJsonLd(payload);

    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(JSON.parse(serialized)).toEqual(payload);
  });
});

describe('seeded founder profiles (AD-84)', () => {
  it('seeds the two verified founder profiles in sameAs, and nothing else', () => {
    expect([...STUDIO_PROFILE.founderSameAs]).toEqual([
      'https://www.linkedin.com/in/mehrshud',
      'https://github.com/omnilertlab',
    ]);
    // The lab's own site is the Organization's url, not a profile of the person.
    expect(STUDIO_PROFILE.founderSameAs).not.toContain('https://omnilert.tech');
    expect(STUDIO_PROFILE.founderProfileUrl).toBe('https://github.com/omnilertlab');
  });

  it('seeds social links the DB read model can actually parse (AD-84 RSS fix)', () => {
    // Regression: the old relative RSS '/changelog' entry failed
    // socialLinksSchema (z.string().url()), so parseJsonColumn fell back to
    // [] and the served Organization silently lost ALL of sameAs. The seed
    // must satisfy the same schema the DB read path enforces.
    const parsed = socialLinksSchema.safeParse(STUDIO_PROFILE.socialLinks);
    expect(parsed.success).toBe(true);
    expect(STUDIO_PROFILE.socialLinks.map((link) => link.url)).toEqual([
      'https://github.com/omnilertlab',
      'https://www.linkedin.com/company/omnilertlab',
    ]);
    const graph = buildSiteGraph(
      { ...studio, socialLinks: [...STUDIO_PROFILE.socialLinks] },
      BASE_URL,
    );
    expect(nodeOfType(graph, 'Organization').sameAs).toEqual([
      'https://github.com/omnilertlab',
      'https://www.linkedin.com/company/omnilertlab',
    ]);
  });
});

describe('robots metadata', () => {
  it('uses a host-only value and an absolute sitemap while blocking private surfaces', () => {
    const result = buildRobots(BASE_URL);
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const wildcard = rules.find((rule) => rule.userAgent === '*');
    const disallow = wildcard?.disallow ?? [];
    const normalized = Array.isArray(disallow) ? disallow : [disallow];

    expect(result.sitemap).toBe(BASE_URL + '/sitemap.xml');
    expect(result.host).toBe('studio.example.test');
    expect(normalized).toEqual(expect.arrayContaining(['/admin', '/api/', '/privacy/my-data', '/search']));
  });
});
