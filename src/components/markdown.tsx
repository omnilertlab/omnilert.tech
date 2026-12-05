import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import { SANITIZE_SCHEMA } from "@/lib/security/sanitize-md";

const components: Components = {
  h1: ({ children }) => <h1 className="mt-10 text-heading-sm font-semibold tracking-tight text-ink">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-10 text-2xl font-semibold tracking-tight text-ink">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-8 text-xl font-semibold tracking-tight text-ink">{children}</h3>,
  p: ({ children }) => <p className="mt-4 leading-relaxed text-muted">{children}</p>,
  a: ({ href, children }) => (
    <a href={href} className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="mt-4 list-disc space-y-2 pl-6 text-muted">{children}</ul>,
  ol: ({ children }) => <ol className="mt-4 list-decimal space-y-2 pl-6 text-muted">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="mt-4 border-l-2 border-line pl-4 text-muted">{children}</blockquote>
  ),
  code: ({ children, className }) => {
    const isBlock = typeof className === "string" && className.includes("language-");
    return isBlock ? (
      <code className="block scroll-region overflow-x-auto rounded border border-line bg-surface p-4 font-mono text-xs leading-6 text-ink" tabIndex={0}>
        {children}
      </code>
    ) : (
      <code className="rounded border border-line bg-surface px-1 py-0.5 font-mono text-xs text-ink">{children}</code>
    );
  },
  pre: ({ children }) => <pre className="mt-4">{children}</pre>,
  table: ({ children }) => (
    <div className="mt-6 scroll-region overflow-x-auto rounded border border-line" tabIndex={0}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface text-left">{children}</thead>,
  th: ({ children }) => <th className="border-b border-line px-3 py-2 font-medium text-ink">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2 text-muted">{children}</td>,
  hr: () => <hr className="mt-10 border-line" />,
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="max-w-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, SANITIZE_SCHEMA as never], rehypeSlug, [rehypeAutolinkHeadings, { behavior: "wrap" }]]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
