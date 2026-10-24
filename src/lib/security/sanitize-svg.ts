/**
 * Isomorphic SVG sanitizer ([SEC-5]).
 *
 * XML-mode allowlist: scripts, `foreignObject`, `use`, `style`, entity
 * declarations (XXE), event handlers, external URLs, depth > 6 and payloads
 * larger than 16 KB are rejected. Runs in Node and the browser (it only uses
 * plain string/parse logic from htmlparser2 with `xmlMode`).
 */
import { Parser } from 'htmlparser2';

export const MAX_SVG_BYTES = 16 * 1024;
export const MAX_SVG_DEPTH = 6;

export const ALLOWED_ELEMENTS = new Set([
  'svg', 'g', 'defs', 'symbol', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline',
  'polygon', 'text', 'tspan', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern',
]);

export const ALLOWED_ATTRIBUTES = new Set([
  'xmlns', 'xmlns:xlink', 'viewBox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r',
  'rx', 'ry', 'd', 'points', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'transform', 'offset', 'stop-color',
  'stop-opacity', 'id', 'class', 'role', 'aria-label', 'aria-labelledby', 'focusable', 'font-family',
  'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'letter-spacing', 'clip-path', 'mask',
  'gradientUnits', 'gradientTransform', 'patternUnits', 'preserveAspectRatio',
]);

const FORBIDDEN_ELEMENTS = new Set(['script', 'foreignObject', 'use', 'style', 'image', 'iframe', 'object', 'embed', 'animate', 'set', 'handler']);
const URL_ATTRIBUTES = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);
const DANGEROUS_URL = /(?:javascript:|data:text\/html|vbscript:)/i;
const DANGEROUS_VALUE = /(?:<!ENTITY|<!DOCTYPE|@import|expression\(|url\s*\()/i;

export interface SvgSanitizeIssue {
  readonly rule: string;
  readonly detail: string;
}

export interface SvgSanitizeResult {
  readonly ok: boolean;
  readonly svg: string | null;
  readonly issues: readonly SvgSanitizeIssue[];
}

/** Reject entity declarations, doctypes, CDATA scripts and malformed XML early. */
function preflight(input: string, issues: SvgSanitizeIssue[]): void {
  const bytes = Buffer.byteLength(input, 'utf8');
  if (bytes > MAX_SVG_BYTES) issues.push({ rule: 'size-limit', detail: 'SVG exceeds ' + String(MAX_SVG_BYTES) + ' bytes (' + String(bytes) + ')' });
  if (/<!ENTITY/i.test(input)) issues.push({ rule: 'xxe-entity', detail: 'Entity declarations are forbidden' });
  if (/<!DOCTYPE/i.test(input)) issues.push({ rule: 'doctype', detail: 'DOCTYPE declarations are forbidden' });
  if (/<\?xml-stylesheet/i.test(input)) issues.push({ rule: 'xml-stylesheet', detail: 'Processing instructions are forbidden' });
  if (!/^\s*(?:<\?xml[^>]*\?>\s*)?<svg\b/i.test(input)) issues.push({ rule: 'root-element', detail: 'Document root must be <svg>' });
}

interface Token { readonly type: 'open' | 'close'; readonly name: string; readonly attribs: Record<string, string>; readonly selfClosing: boolean; }

/** Parse SVG markup into a shallow token stream (for allowlist validation). */
export function parseSvgTokens(input: string): Token[] {
  const tokens: Token[] = [];
  const parser = new Parser(
    {
      onopentag(name, attribs) {
        tokens.push({ type: 'open', name, attribs, selfClosing: false });
      },
      onclosetag(name, isImplied) {
        if (!isImplied) tokens.push({ type: 'close', name, attribs: {}, selfClosing: true });
      },
    },
    { xmlMode: true, decodeEntities: true, lowerCaseAttributeNames: false },
  );
  parser.write(input);
  parser.end();
  return tokens;
}

/** Validate + normalise an SVG string; returns the original markup when clean. */
export function sanitizeSvg(input: string): SvgSanitizeResult {
  const issues: SvgSanitizeIssue[] = [];
  if (typeof input !== 'string' || input.trim().length === 0) {
    return { ok: false, svg: null, issues: [{ rule: 'empty', detail: 'SVG input is empty' }] };
  }
  preflight(input, issues);
  if (issues.length > 0) return { ok: false, svg: null, issues };

  const tokens = parseSvgTokens(input);
  let depth = 0;
  let sawRoot = false;
  for (const token of tokens) {
    if (token.type === 'open') {
      depth += 1;
      if (depth > MAX_SVG_DEPTH) issues.push({ rule: 'depth-limit', detail: 'SVG nesting deeper than ' + String(MAX_SVG_DEPTH) });
      if (!sawRoot) {
        sawRoot = true;
        if (token.name !== 'svg') issues.push({ rule: 'root-element', detail: 'Document root must be <svg>' });
      }
      if (FORBIDDEN_ELEMENTS.has(token.name)) issues.push({ rule: 'forbidden-element', detail: '<' + token.name + '> is not allowed' });
      else if (!ALLOWED_ELEMENTS.has(token.name)) issues.push({ rule: 'unknown-element', detail: '<' + token.name + '> is not allowlisted' });
      for (const [attribute, value] of Object.entries(token.attribs)) {
        const lower = attribute.toLowerCase();
        if (lower.startsWith('on')) issues.push({ rule: 'event-handler', detail: 'Attribute ' + attribute + ' is not allowed' });
        else if (!ALLOWED_ATTRIBUTES.has(attribute)) issues.push({ rule: 'unknown-attribute', detail: 'Attribute ' + attribute + ' is not allowlisted' });
        if (URL_ATTRIBUTES.has(lower) && (lower !== 'href' || !value.startsWith('#'))) {
          issues.push({ rule: 'external-reference', detail: 'URL attribute ' + attribute + ' is not allowed' });
        }
        if (DANGEROUS_URL.test(value)) {
          issues.push({ rule: 'dangerous-url', detail: 'Dangerous URL scheme in ' + attribute });
        } else if (DANGEROUS_VALUE.test(value)) {
          issues.push({ rule: 'dangerous-value', detail: 'Value of ' + attribute + ' is not allowed' });
        }
      }
    } else {
      depth = Math.max(0, depth - 1);
    }
  }
  if (tokens.length === 0 || !sawRoot) issues.push({ rule: 'root-element', detail: 'No <svg> element found' });
  const ok = issues.length === 0;
  return { ok, svg: ok ? input.trim() : null, issues };
}

/** Convenience predicate: true when the SVG is safe to embed. */
export function isSafeSvg(input: string): boolean {
  return sanitizeSvg(input).ok;
}
