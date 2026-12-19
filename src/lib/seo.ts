import type { Metadata, MetadataRoute } from 'next';
import { seoDefaultsSchema } from '@/lib/content/schemas';
import type { StudioProfile } from '@/lib/content/studio';

export type JsonLdNode = Record<string, unknown>;

export interface JsonLdGraph {
  '@context': 'https://schema.org';
  '@graph': JsonLdNode[];
}

export interface WebPageInput {
  readonly path: string;
  readonly name: string;
  readonly description: string;
}

/** Resolve the public origin from an explicit deployment URL or persisted site settings. */
export function resolvePublicBaseUrl(
  studio: StudioProfile,
  configuredBaseUrl?: string,
  environment: 'development' | 'test' | 'production' = 'production',
): string {
  if (configuredBaseUrl && configuredBaseUrl.trim().length > 0) return configuredBaseUrl.trim();
  if (environment === 'production') return new URL('https://' + studio.primaryDomain).toString();
  return 'http://localhost:3000/';
}

/** Resolve a site-relative path against the configured public origin. */
export function absoluteSiteUrl(baseUrl: string, path: string): string {
  return new URL(path, baseUrl).toString();
}

export function repositoryBelongsToFounderProfile(repositoryUrl: string | undefined, founderProfileUrl: string): boolean {
  if (!repositoryUrl) return false;
  try {
    const repository = new URL(repositoryUrl);
    const profile = new URL(founderProfileUrl);
    if (repository.protocol !== 'https:' || profile.protocol !== 'https:' || repository.host.toLowerCase() !== profile.host.toLowerCase()) {
      return false;
    }
    const repositoryParts = repository.pathname.split('/').filter(Boolean);
    const profileNamespace = profile.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
    return repositoryParts.length >= 2 && repositoryParts[0]?.toLowerCase() === profileNamespace;
  } catch {
    return false;
  }
}

function nonEmpty(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function uniqueHttpsUrls(values: readonly string[]): string[] {
  const urls = new Set<string>();
  for (const value of values) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:') urls.add(url.toString());
    } catch {
      // Invalid legacy profile links are not evidence and must not enter schema.
    }
  }
  return [...urls];
}

function twitterCard(value: string | undefined): 'summary' | 'summary_large_image' | 'player' | 'app' {
  return value === 'summary' || value === 'summary_large_image' || value === 'player' || value === 'app'
    ? value
    : 'summary_large_image';
}

/** Build root metadata entirely from site_settings and the configured base URL. */
export function buildRootMetadata(studio: StudioProfile, baseUrl: string): Metadata {
  if (studio.featureFlags.publicSiteEnabled === false) {
    return {
      metadataBase: new URL(baseUrl),
      title: studio.studioName,
      robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    };
  }
  const parsedSeo = seoDefaultsSchema.safeParse(studio.seoDefaults);
  const seo = parsedSeo.success ? parsedSeo.data : {};
  const defaultTitle = nonEmpty(seo.title) ?? `${studio.studioName} — ${studio.founderName}`;
  const titleTemplate = nonEmpty(seo.titleTemplate) ?? `%s · ${studio.studioName}`;
  const description = nonEmpty(seo.description) ?? nonEmpty(seo.defaultDescription) ?? studio.heroSubheadline;
  const noindex = seo.noindex === true;
  const keywords = [...new Set((seo.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean))];
  const ogImage = nonEmpty(seo.ogImage);
  const ogImageAlt = nonEmpty(seo.ogImageAlt);
  const twitterHandle = nonEmpty(seo.twitterHandle);
  const images = ogImage
    ? [{ url: ogImage, ...(ogImageAlt ? { alt: ogImageAlt } : {}) }]
    : undefined;

  const openGraph: NonNullable<Metadata['openGraph']> = {
    type: 'website',
    url: './',
    siteName: studio.studioName,
    title: defaultTitle,
    description,
    locale: studio.locale,
    ...(images ? { images } : {}),
  };
  const twitter: NonNullable<Metadata['twitter']> = {
    card: twitterCard(seo.twitterCard),
    title: defaultTitle,
    description,
    ...(images ? { images } : {}),
    ...(twitterHandle ? { site: twitterHandle } : {}),
  };

  return {
    metadataBase: new URL(baseUrl),
    verification: { other: { 'msvalidate.01': '2D0EFA3CE5CEFFAD46DBA8A4CFEBDCE6' } },
    title: { default: defaultTitle, template: titleTemplate },
    description,
    icons: {
      icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
      shortcut: [{ url: "/favicon.ico" }],
      apple: [{ url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    },
    alternates: {
      canonical: './',
      ...(studio.featureFlags.releasesEnabled !== false
        ? { types: { 'application/rss+xml': '/changelog.xml' } }
        : {}),
    },
    openGraph,
    twitter,
    authors: [{ name: studio.founderName, url: studio.founderProfileUrl }],
    creator: studio.founderName,
    ...(noindex
      ? { robots: { index: false, follow: false, googleBot: { index: false, follow: false } } }
      : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
  };
}

/** Build the site-wide entity graph without adding unverified history or imagery. */
export function buildSiteGraph(studio: StudioProfile, baseUrl: string): JsonLdGraph {
  const websiteId = absoluteSiteUrl(baseUrl, '/#website');
  const organizationId = absoluteSiteUrl(baseUrl, '/#organization');
  const founderId = absoluteSiteUrl(baseUrl, '/about#founder');
  const profileId = absoluteSiteUrl(baseUrl, '/about');
  const founderProfiles = uniqueHttpsUrls(studio.founderSameAs);
  const organizationProfiles = uniqueHttpsUrls(studio.socialLinks.map((link) => link.url));

  // AD-84: the Person's canonical URL is the /about profile page, not an
  // external profile. sameAs carries the verified external profiles (LinkedIn
  // + GitHub, from the seed); worksFor ties the founder to the Organization;
  // knowsAbout lists only verified expertise (LinkedIn headline + what the
  // lab builds). No image: no site-hosted founder portrait exists.
  const person: JsonLdNode = {
    '@type': 'Person',
    '@id': founderId,
    name: studio.founderName,
    url: profileId,
    description: studio.founderBio,
    jobTitle: studio.founderRole,
    worksFor: { '@id': organizationId },
    knowsAbout: [
      'Full-stack software development',
      'Cisco wireless and security',
      'Developer APIs',
      'Model Context Protocol (MCP) servers',
      'Apify Actors',
      'Minecraft and FiveM game-server software',
    ],
    ...(founderProfiles.length > 0 ? { sameAs: founderProfiles } : {}),
  };
  const profilePage: JsonLdNode = {
    '@type': 'ProfilePage',
    '@id': profileId,
    url: profileId,
    name: `${studio.founderName} — ${studio.founderRole}`,
    description: studio.founderBio,
    inLanguage: studio.locale,
    mainEntity: { '@id': founderId },
    isPartOf: { '@id': websiteId },
  };
  const organization: JsonLdNode = {
    '@type': 'Organization',
    '@id': organizationId,
    name: studio.studioName,
    ...(nonEmpty(studio.legalEntityName) ? { legalName: studio.legalEntityName } : {}),
    url: absoluteSiteUrl(baseUrl, '/'),
    description: studio.heroSubheadline,
    email: studio.supportEmail,
    founder: { '@id': founderId },
    ...(organizationProfiles.length > 0 ? { sameAs: organizationProfiles } : {}),
  };
  const website: JsonLdNode = {
    '@type': 'WebSite',
    '@id': websiteId,
    url: absoluteSiteUrl(baseUrl, '/'),
    name: studio.studioName,
    description: studio.heroSubheadline,
    inLanguage: studio.locale,
    publisher: { '@id': organizationId },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [person, profilePage, organization, website],
  };
}

/** Build a page node for callers that know the page's visible title and summary. */
export function buildWebPage(studio: StudioProfile, baseUrl: string, input: WebPageInput): JsonLdNode {
  const url = absoluteSiteUrl(baseUrl, input.path);
  return {
    '@type': 'WebPage',
    '@id': url,
    url,
    name: input.name,
    description: input.description,
    inLanguage: studio.locale,
    isPartOf: { '@id': absoluteSiteUrl(baseUrl, '/#website') },
    about: { '@id': absoluteSiteUrl(baseUrl, '/#organization') },
  };
}

/** Serialize JSON-LD without allowing data to terminate its script element. */
export function serializeJsonLd(value: unknown): string {
  const json = JSON.stringify(value) ?? 'null';
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Crawl guidance complements, but never replaces, server-side access controls. */
export function buildRobots(baseUrl: string): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api/', '/login', '/preview', '/privacy/my-data', '/search'],
      },
    ],
    sitemap: absoluteSiteUrl(baseUrl, '/sitemap.xml'),
    host: new URL(baseUrl).host,
  };
}
