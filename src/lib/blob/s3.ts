import { createHash, createHmac } from 'node:crypto';
import type { BlobMetadata, BlobStore } from '@/lib/types';
import { assertSafeBlobKey } from './memory';

export interface S3Options {
  readonly endpoint: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly region?: string;
  readonly publicBaseUrl?: string;
  readonly fetcher?: typeof fetch;
  readonly now?: () => number;
}

function sha256Hex(payload: string | Uint8Array): string {
  return createHash('sha256').update(payload).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** RFC 2104 HMAC-SHA256 signature for AWS SigV4 (single-chunk payloads). */
export function signRequest(options: S3Options, method: string, url: URL, body: Uint8Array, contentType: string): Record<string, string> {
  const now = new Date(options.now ? options.now() : Date.now());
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = options.region ?? 'auto';
  const payloadHash = sha256Hex(body);
  const host = url.host;
  const canonicalHeaders = 'host:' + host + '\n' + 'x-amz-content-sha256:' + payloadHash + '\n' + 'x-amz-date:' + amzDate + '\n';
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, url.pathname, url.searchParams.toString(), canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac('AWS4' + options.secretAccessKey, dateStamp), region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  return {
    Authorization: 'AWS4-HMAC-SHA256 Credential=' + options.accessKeyId + '/' + scope + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    'Content-Type': contentType,
  };
}

/** S3 / Cloudflare R2 driver over the S3 REST API ([ARC-3]). */
export class S3BlobStore implements BlobStore {
  private readonly options: S3Options;
  private readonly fetcher: typeof fetch;

  constructor(options: S3Options) {
    this.options = options;
    this.fetcher = options.fetcher ?? fetch;
  }

  private url(key?: string): URL {
    const base = this.options.endpoint.replace(/\/+$/, '') + '/' + this.options.bucket;
    return new URL(base + (key ? '/' + key.split('/').map(encodeURIComponent).join('/') : ''));
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<BlobMetadata> {
    assertSafeBlobKey(key);
    const url = this.url(key);
    const headers = signRequest(this.options, 'PUT', url, bytes, contentType);
    const response = await this.fetcher(url, { method: 'PUT', headers, body: new Uint8Array(bytes) });
    if (!response.ok) throw new Error('S3 PUT failed with status ' + String(response.status));
    return {
      key,
      size: bytes.byteLength,
      contentType,
      createdAt: new Date(this.options.now ? this.options.now() : Date.now()).toISOString(),
      etag: sha256Hex(bytes).slice(0, 32),
    };
  }

  async get(key: string): Promise<{ bytes: Uint8Array; meta: BlobMetadata } | null> {
    assertSafeBlobKey(key);
    const url = this.url(key);
    const headers = signRequest(this.options, 'GET', url, new Uint8Array(0), 'application/octet-stream');
    const response = await this.fetcher(url, { method: 'GET', headers });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('S3 GET failed with status ' + String(response.status));
    const buffer = new Uint8Array(await response.arrayBuffer());
    return {
      bytes: buffer,
      meta: {
        key,
        size: buffer.byteLength,
        contentType: response.headers.get('content-type') ?? 'application/octet-stream',
        createdAt: response.headers.get('last-modified') ?? new Date().toISOString(),
        etag: sha256Hex(buffer).slice(0, 32),
      },
    };
  }

  async del(key: string): Promise<boolean> {
    assertSafeBlobKey(key);
    const url = this.url(key);
    const headers = signRequest(this.options, 'DELETE', url, new Uint8Array(0), 'application/octet-stream');
    const response = await this.fetcher(url, { method: 'DELETE', headers });
    return response.ok;
  }

  async list(prefix = ''): Promise<BlobMetadata[]> {
    const url = this.url();
    url.searchParams.set('list-type', '2');
    if (prefix) url.searchParams.set('prefix', prefix);
    const headers = signRequest(this.options, 'GET', url, new Uint8Array(0), 'application/octet-stream');
    const response = await this.fetcher(url, { method: 'GET', headers });
    if (!response.ok) throw new Error('S3 LIST failed with status ' + String(response.status));
    const xml = await response.text();
    const out: BlobMetadata[] = [];
    const pattern = /<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<LastModified>([^<]+)<\/LastModified>[\s\S]*?<ETag>([^<]+)<\/ETag>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(xml)) !== null) {
      out.push({
        key: match[1] ?? '',
        createdAt: match[2] ?? '',
        etag: (match[3] ?? '').replace(/"/g, ''),
        size: Number(match[4] ?? '0'),
        contentType: 'application/octet-stream',
      });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }

  async stat(key: string): Promise<BlobMetadata | null> {
    const found = await this.get(key);
    return found ? found.meta : null;
  }

  async getSignedDownloadUrl(key: string, _ttlSeconds = 300): Promise<string | null> {
    if (!this.options.publicBaseUrl) return null;
    assertSafeBlobKey(key);
    return this.options.publicBaseUrl.replace(/\/+$/, '') + '/' + key.split('/').map(encodeURIComponent).join('/');
  }
}
