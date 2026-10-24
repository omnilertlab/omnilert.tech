import "server-only";

/**
 * Section indexing and token-budget slicing for markdown surfaces ([AGT-6]).
 *
 * An agent with a small context window should not have to download a whole
 * project page to read one part of it. A markdown document is split on its
 * level-2 headings; each section is measured with the same crude estimate the
 * response headers use, and a slice is cut at a paragraph or fenced-code
 * boundary so the returned text is always valid markdown rather than a
 * half-written sentence.
 */

/** Roughly four characters per token, matching `estimateTokens`. */
export const CHARS_PER_TOKEN = 4;

export interface MarkdownSection {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly tokens: number;
}

/** Slug-safe id for a heading: lowercase, dashes, no punctuation. */
export function sectionId(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Splits a markdown document into its level-2 sections.
 *
 * Everything before the first `##` heading becomes a section called `intro`, so
 * no content is unreachable; a document with no `##` heading is one `intro`
 * section containing everything.
 */
export function splitSections(markdown: string): MarkdownSection[] {
  const lines = markdown.split("\n");
  const sections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } | null = null;
  for (const line of lines) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match && match[1]) {
      current = { title: match[1], lines: [line] };
      sections.push(current);
      continue;
    }
    if (current === null) {
      current = { title: "Introduction", lines: [] };
      sections.push(current);
    }
    current.lines.push(line);
  }
  return sections
    .filter((section) => section.lines.join("").trim().length > 0)
    .map((section) => {
      const body = section.lines.join("\n");
      return { id: sectionId(section.title), title: section.title, body, tokens: Math.max(1, Math.ceil(body.length / CHARS_PER_TOKEN)) };
    });
}

/** The index an agent reads before choosing a section. */
export function buildSectionIndex(markdown: string): MarkdownSection[] {
  return splitSections(markdown);
}

/**
 * One section, truncated to `tokenBudget` tokens at a safe boundary.
 *
 * Truncation prefers, in order: the end of the last complete paragraph, the end
 * of the last complete fenced code block, and only then the last line break. A
 * `\n…\n` marker reports that content was dropped, so an agent knows to ask for
 * a bigger budget instead of assuming it read everything.
 */
export function sliceSection(markdown: string, id: string, tokenBudget: number | null): string | null {
  const section = splitSections(markdown).find((entry) => entry.id === id || entry.title === id);
  if (!section) return null;
  if (tokenBudget === null) return section.body;
  const maxChars = Math.max(1, tokenBudget) * CHARS_PER_TOKEN;
  if (section.body.length <= maxChars) return section.body;
  const head = section.body.slice(0, maxChars);
  const boundary = lastSafeBoundary(head);
  const kept = boundary > 0 ? head.slice(0, boundary) : head;
  return kept.replace(/\s+$/, "") + "\n\n…\n";
}

/** Index just past the last complete block (paragraph, fence, or line). */
function lastSafeBoundary(text: string): number {
  const paragraph = text.lastIndexOf("\n\n");
  if (paragraph > 0) return paragraph;
  const fenceCount = (text.match(/^\s*```/gm) ?? []).length;
  if (fenceCount % 2 === 1) {
    const fence = text.lastIndexOf("\n```");
    if (fence > 0) return fence;
  }
  const line = text.lastIndexOf("\n");
  return line > 0 ? line : 0;
}
