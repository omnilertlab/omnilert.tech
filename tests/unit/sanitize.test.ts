import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ALLOWED_ELEMENTS, MAX_SVG_DEPTH, isSafeSvg, parseSvgTokens, sanitizeSvg } from '@/lib/security/sanitize-svg';
import { SANITIZE_SCHEMA, safeMarkdownUrl, sanitizeMarkdown, sanitizeMarkdownLinks } from '@/lib/security/sanitize-md';

const numRuns = 1000;
const CLEAN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" role="img" aria-label="dot"><rect width="10" height="10" fill="#000000"/></svg>';

describe('SEC-5: SVG sanitizer', () => {
  it('accepts an allowlisted SVG verbatim', () => {
    const result = sanitizeSvg(CLEAN_SVG);
    expect(result.ok).toBe(true);
    expect(result.svg).toBe(CLEAN_SVG.trim());
    expect(isSafeSvg(CLEAN_SVG)).toBe(true);
    expect(ALLOWED_ELEMENTS.has('path')).toBe(true);
  });

  const rejected: [string, string][] = [
    ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'forbidden-element'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>', 'forbidden-element'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><use href="#x"/></svg>', 'forbidden-element'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><style>body{}</style></svg>', 'forbidden-element'],
    ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect/></svg>', 'event-handler'],
    ['<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>', 'xxe-entity'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.com/x.png"/></svg>', 'forbidden-element'],
    ['<div><svg xmlns="http://www.w3.org/2000/svg"/></div>', 'root-element'],
    ['', 'empty'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><path d="x" href="https://evil.com"/></svg>', 'external-reference'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><rect fill="javascript:alert(1)"/></svg>', 'dangerous-url'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><unknownThing/></svg>', 'unknown-element'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><rect data-x="1"/></svg>', 'unknown-attribute'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><rect fill="expression(alert(1))"/></svg>', 'dangerous-value'],
    ['<svg xmlns="http://www.w3.org/2000/svg"><rect fill="@import url(x)"/></svg>', 'dangerous-value'],
  ];
  it.each(rejected)('rejects %s (%s)', (svg, rule) => {
    const result = sanitizeSvg(svg);
    expect(result.ok).toBe(false);
    expect(result.svg).toBeNull();
    expect(result.issues.filter((issue) => issue.rule === rule).length).toBeGreaterThan(0);
  });

  it('enforces the depth and size limits', () => {
    const nested = '<svg xmlns="http://www.w3.org/2000/svg">' + '<g>'.repeat(MAX_SVG_DEPTH + 2) + '</g>'.repeat(MAX_SVG_DEPTH + 2) + '</svg>';
    expect(sanitizeSvg(nested).issues.map((issue) => issue.rule)).toContain('depth-limit');
    const huge = '<svg xmlns="http://www.w3.org/2000/svg"><desc>' + 'a'.repeat(17 * 1024) + '</desc></svg>';
    expect(sanitizeSvg(huge).issues.map((issue) => issue.rule)).toContain('size-limit');
    expect(sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg">' + '<g>'.repeat(3) + '</g>'.repeat(3) + '</svg>').ok).toBe(true);
  });

  it('rejects processing instructions and truncated roots', () => {
    expect(sanitizeSvg('<?xml-stylesheet type="text/xsl" href="https://evil.com/x.xsl"?><svg xmlns="http://www.w3.org/2000/svg"/>')
      .issues.map((issue) => issue.rule)).toContain('xml-stylesheet');
    const truncated = sanitizeSvg('<svg');
    expect(truncated.ok).toBe(false);
    expect(truncated.issues.map((issue) => issue.rule)).toContain('root-element');
    expect(sanitizeSvg('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>').ok).toBe(true);
  });

  it('tokenizes markup without executing it', () => {
    const tokens = parseSvgTokens(CLEAN_SVG);
    expect(tokens[0]?.name).toBe('svg');
    expect(tokens.filter((token) => token.type === 'close').length).toBeGreaterThan(0);
  });

  it('property: script-ish payloads are never accepted', () => {
    fc.assert(fc.property(fc.string({ maxLength: 60 }), (payload) => {
      const injected = '<svg xmlns="http://www.w3.org/2000/svg"><text>' + payload + '</text><script>' + payload + '</script></svg>';
      expect(sanitizeSvg(injected).ok).toBe(false);
    }), { numRuns });
  });

  it('property: allowlisted primitive shapes are accepted', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 200 }), (w, h) => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + String(w) + '" height="' + String(h) + '"><circle cx="5" cy="5" r="4"/></svg>';
      expect(sanitizeSvg(svg).ok).toBe(true);
    }), { numRuns });
  });
});

describe('SEC-6: markdown sanitization', () => {
  it('exposes a strict allowlist schema', () => {
    expect(SANITIZE_SCHEMA.strip).toContain('script');
    expect(SANITIZE_SCHEMA.protocols.href).not.toContain('javascript');
    expect(SANITIZE_SCHEMA.clobberPrefix).toBe('user-content-');
  });

  it('strips raw HTML blocks, handlers and dangerous protocols', () => {
    const input = 'Hello <script>alert(1)</script> world <div onclick="x()">y</div> <a href="javascript:alert(1)">bad</a>';
    const result = sanitizeMarkdown(input);
    expect(result.ok).toBe(false);
    expect(result.markdown).not.toMatch(/<script/i);
    expect(result.markdown).not.toMatch(/onclick=/i);
    expect(result.markdown).not.toMatch(/javascript:/i);
    expect(result.stripped).toContain('raw-html-block');
    expect(result.stripped).toContain('event-handler');
    expect(result.stripped).toContain('dangerous-protocol');
  });

  it('keeps clean markdown untouched', () => {
    const clean = '# Title\n\nSome **bold** text with [link](https://example.com).';
    const result = sanitizeMarkdown(clean);
    expect(result.ok).toBe(true);
    expect(result.markdown).toBe(clean);
    expect(result.stripped).toEqual([]);
  });

  it('removes html comments and iframes', () => {
    const result = sanitizeMarkdown('a<!-- secret -->b<iframe src="https://x"></iframe>c');
    expect(result.stripped).toContain('html-comment');
    expect(result.stripped).toContain('raw-html-block');
    expect(result.markdown).toBe('abc');
  });

  it('validates link targets', () => {
    expect(safeMarkdownUrl('#a').safe).toBe(true);
    expect(safeMarkdownUrl('/projects').safe).toBe(true);
    expect(safeMarkdownUrl('//evil.com').safe).toBe(false);
    expect(safeMarkdownUrl('mailto:a@b.co').safe).toBe(true);
    expect(safeMarkdownUrl('').safe).toBe(false);
    expect(safeMarkdownUrl('https://example.com').safe).toBe(true);
    expect(safeMarkdownUrl('http://127.0.0.1/').safe).toBe(false);
    expect(safeMarkdownUrl('javascript:alert(1)').safe).toBe(false);
    expect(sanitizeMarkdownLinks('[ok](https://example.com) [bad](javascript:alert(1)) [rel](/x)')).toBe('[ok](https://example.com) [bad](#) [rel](/x)');
    expect(sanitizeMarkdownLinks('[one](javascript:void(0))')).toBe('[one](#)');
  });

  it('property: no javascript: or event handler survives', () => {
    fc.assert(fc.property(fc.string({ maxLength: 50 }), fc.string({ maxLength: 50 }), (a, b) => {
      const hostile = a + '<script>' + b + '</script><img src=x onerror=alert(1)>' + b;
      const result = sanitizeMarkdown(hostile);
      expect(result.markdown).not.toMatch(/<script/i);
      expect(result.markdown).not.toMatch(/onerror\s*=/i);
    }), { numRuns });
  });
});
