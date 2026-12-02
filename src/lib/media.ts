import 'server-only';
import { eq } from 'drizzle-orm';
import type { DbClient } from '@/lib/db';
import { mediaAssets } from '@/lib/db/schema';
import { assertSafeBlobKey, blobEtag, resolveBlob } from '@/lib/blob';
import { sanitizeSvg } from '@/lib/security/sanitize-svg';
import type { BlobStore } from '@/lib/types';

/**
 * Media serving ([MED-*], [SEC-12]).
 *
 * `/api/media/[...key]` reads from the configured blob driver, never from the
 * filesystem path the request names. A key is validated first (no leading slash,
 * no "..", no scheme, no control characters), so a traversal attempt is a 400
 * before the store is even consulted. Responses carry a strong ETag derived from
 * the bytes, honour `If-None-Match` with a 304, and support a single byte range.
 */

/** Content types the platform serves; anything else is refused. */
export const MEDIA_CONTENT_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  json: 'application/json',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

/** Extension for a stored key, lowercased, or null when unknown. */
export function contentTypeFor(key: string, declared?: string | null): string {
  const declaredType = (declared ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (declaredType.startsWith('image/') || declaredType === 'application/pdf' || declaredType === 'application/json') return declaredType;
  const extension = key.includes('.') ? key.slice(key.lastIndexOf('.') + 1).toLowerCase() : '';
  return MEDIA_CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

export interface RangeRequest {
  readonly start: number;
  readonly end: number;
}

/** Parses one byte range; malformed or multi-range headers are ignored. */
export function parseRangeHeader(header: string | null, size: number): RangeRequest | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  const hasStart = rawStart !== undefined && rawStart !== '';
  const hasEnd = rawEnd !== undefined && rawEnd !== '';
  if (!hasStart && !hasEnd) return null;
  if (!hasStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    if (size === 0) return "unsatisfiable";
    const start = Math.max(size - suffix, 0);
    return { start, end: size - 1 };
  }
  const start = Number(rawStart);
  if (!Number.isFinite(start)) return null;
  if (hasEnd) {
    const end = Number(rawEnd);
    if (!Number.isFinite(end) || start > end) return null;
  }
  if (size === 0 || start >= size) return "unsatisfiable";
  const end = hasEnd ? Number(rawEnd) : size - 1;
  return { start, end: Math.min(end, size - 1) };
}

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (header === null) return false;
  return header.split(',').some((candidate) => {
    const value = candidate.trim();
    return value === '*' || value.replace(/^W\//, '') === etag;
  });
}

export interface MediaResponse {
  readonly response: Response;
}

const MEDIA_CSP = "default-src 'none'; sandbox";

function baseHeaders(contentType: string, etag: string): Record<string, string> {
  return {
    'content-type': contentType,
    etag,
    'cache-control': 'public, max-age=60, s-maxage=31536000, immutable',
    'x-content-type-options': 'nosniff',
    'content-security-policy': MEDIA_CSP,
    'access-control-allow-origin': '*',
  };
}

function unsafeSvgResponse(): Response {
  return new Response(JSON.stringify({
    error: { code: 'unsafe_svg', message: 'SVG media failed security validation' },
  }), {
    status: 422,
    headers: {
      'content-type': 'application/problem+json',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': MEDIA_CSP,
    },
  });
}

/** 400s for a hostile key; the store is never touched. */
export function validateMediaKey(rawKey: string): string {
  const key = rawKey.replace(/^\/+/, '');
  try {
    assertSafeBlobKey(key);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error('invalid_media_key: ' + message);
  }
  return key;
}

export interface ServeMediaOptions {
  readonly key: string;
  readonly request: Request;
  readonly blob?: BlobStore;
  readonly db?: DbClient | undefined;
}

/** Builds the HTTP response for one media key. */
export async function serveMedia(options: ServeMediaOptions): Promise<Response> {
  let key: string;
  try {
    key = validateMediaKey(options.key);
  } catch {
    return new Response(JSON.stringify({ error: { code: 'invalid_media_key', message: 'Malformed media key' } }), {
      status: 400,
      headers: { 'content-type': 'application/problem+json' },
    });
  }
  const blob = options.blob ?? resolveBlob();
  const stored = await blob.get(key);
  if (!stored) {
    return new Response(JSON.stringify({ error: { code: 'not_found', message: 'No such media asset' } }), {
      status: 404,
      headers: { 'content-type': 'application/problem+json' },
    });
  }
  const declared = options.db
    ? (
        await options.db
          .select({ contentType: mediaAssets.contentType })
          .from(mediaAssets)
          .where(eq(mediaAssets.key, key))
          .limit(1)
      )[0]?.contentType ?? null
    : null;
  const contentType = contentTypeFor(key, declared ?? stored.meta.contentType);
  let bytes = stored.bytes;
  if (contentType.split(';')[0]?.trim().toLowerCase() === 'image/svg+xml') {
    try {
      const decoded = new TextDecoder('utf-8', { fatal: true }).decode(stored.bytes);
      const sanitized = sanitizeSvg(decoded);
      if (!sanitized.ok || sanitized.svg === null) return unsafeSvgResponse();
      bytes = new TextEncoder().encode(sanitized.svg);
    } catch {
      return unsafeSvgResponse();
    }
  }
  const etag = '"' + blobEtag(bytes) + '"';
  const headers = baseHeaders(contentType, etag);
  if (matchesIfNoneMatch(options.request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers });
  }
  const range = parseRangeHeader(options.request.headers.get('range'), bytes.byteLength);
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: { ...headers, 'accept-ranges': 'bytes', 'content-range': 'bytes */' + String(bytes.byteLength) },
    });
  }
  if (range) {
    const slice = bytes.subarray(range.start, range.end + 1);
    return new Response(slice.slice().buffer as ArrayBuffer, {
      status: 206,
      headers: {
        ...headers,
        'content-range': 'bytes ' + String(range.start) + '-' + String(range.end) + '/' + String(bytes.byteLength),
        'accept-ranges': 'bytes',
        'content-length': String(slice.byteLength),
      },
    });
  }
  return new Response(bytes.slice().buffer as ArrayBuffer, {
    status: 200,
    headers: { ...headers, 'accept-ranges': 'bytes', 'content-length': String(bytes.byteLength) },
  });
}