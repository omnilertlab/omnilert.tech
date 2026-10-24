/**
 * Markdown sanitization policy ([SEC-6]).
 *
 * `SANITIZE_SCHEMA` is a rehype-sanitize compatible allowlist (raw HTML is
 * dropped entirely). `sanitizeMarkdown` performs a conservative structural
 * pass that strips `<script>`, `<iframe>`, `style` and event handlers before
 * the markdown AST stage runs.
 */
import { isSafeUrl } from './ssrf';

export interface SafeUrlResult {
  readonly url: string;
  readonly safe: boolean;
  readonly reason: string;
}

export interface SanitizeSchema {
  readonly tagNames: readonly string[];
  readonly attributes: Readonly<Record<string, readonly string[]>>;
  readonly protocols: Readonly<Record<string, readonly string[]>>;
  readonly clobber: readonly string[];
  readonly clobberPrefix: string;
  readonly strip: readonly string[];
}

/** Allowlist for rendered markdown: no raw HTML, safe protocols only. */
export const SANITIZE_SCHEMA: SanitizeSchema = {
  tagNames: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong',
    'del', 'hr', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'span', 'div', 'sup', 'sub', 'kbd',
    'figure', 'figcaption', 'input',
  ],
  attributes: {
    a: ['href', 'title', 'rel', 'id'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    code: ['className'],
    span: ['className'],
    div: ['className'],
    input: ['type', 'checked', 'disabled'],
    '*': ['id', 'lang', 'dir'],
  },
  protocols: {
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  clobber: ['name', 'id'],
  clobberPrefix: 'user-content-',
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'link', 'meta', 'base', 'svg', 'math'],
};

const BLOCK_ELEMENTS = /<\/?(?:script|style|iframe|object|embed|form|link|meta|base|svg|math)\b[^>]*>/gi;
const EVENT_ATTR = /\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL = /\b(?:href|src)\s*=\s*("|')?\s*(?:javascript|vbscript|data):[^\s>]*/gi;

/** Validate a markdown-supplied URL (delegates to the SSRF guard). */
export function safeMarkdownUrl(raw: string): SafeUrlResult {
  const url = raw.trim();
  if (url.length === 0) return { url, safe: false, reason: 'empty' };
  if (url.startsWith('#')) return { url, safe: true, reason: 'anchor' };
  if (url.startsWith('/')) return { url, safe: !url.startsWith('//'), reason: url.startsWith('//') ? 'protocol-relative' : 'internal' };
  if (url.startsWith('mailto:')) return { url, safe: true, reason: 'mailto' };
  return { url, safe: isSafeUrl(url), reason: isSafeUrl(url) ? 'external-https' : 'unsafe-url' };
}

export interface MarkdownSanitizeResult {
  readonly ok: boolean;
  readonly markdown: string;
  readonly stripped: readonly string[];
}

/** Conservative structural sanitizer applied before markdown -> HTML. */
export function sanitizeMarkdown(input: string): MarkdownSanitizeResult {
  const stripped: string[] = [];
  let output = input;
  if (BLOCK_ELEMENTS.test(output)) {
    stripped.push('raw-html-block');
    output = output.replace(BLOCK_ELEMENTS, '');
  }
  BLOCK_ELEMENTS.lastIndex = 0;
  if (EVENT_ATTR.test(output)) {
    stripped.push('event-handler');
    output = output.replace(EVENT_ATTR, '');
  }
  EVENT_ATTR.lastIndex = 0;
  if (JS_URL.test(output)) {
    stripped.push('dangerous-protocol');
    output = output.replace(JS_URL, '');
  }
  JS_URL.lastIndex = 0;
  if (/<!--[\s\S]*?-->/.test(output)) {
    stripped.push('html-comment');
    output = output.replace(/<!--[\s\S]*?-->/g, '');
  }
  return { ok: stripped.length === 0, markdown: output, stripped };
}

/** Rewrite every markdown link target through {@link safeMarkdownUrl}. */
export function sanitizeMarkdownLinks(input: string): string {
  return input.replace(/(!?\[[^\]]*\])\(((?:[^()\s]|\([^()]*\))+)([^)]*)\)/g, (match, label: string, target: string, suffix: string) => {
    const verdict = safeMarkdownUrl(target);
    return verdict.safe ? match : label + '(#)';
  });
}
