import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { cn } from '../utils';

function normalizeMarkdown(text: string): string {
  if (!text) return '';
  // Ensure tables have newlines between rows if squished into a single line: "| |" -> "|\n|"
  return text.replace(/\|\s+(?=\|)/g, '|\n');
}

export function MarkdownContent({ content, className }: { content: string; className?: string }) {
  const normalized = normalizeMarkdown(content);

  return (
    <div className={cn('markdown-content text-sm leading-6 text-slate-200', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={{
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-line bg-surface/40 shadow-sm">
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-line bg-surface/90 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-line/50 bg-panel/30">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="transition-colors hover:bg-surface/50">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-4 py-3 font-semibold text-slate-200">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 text-slate-300 align-top">{children}</td>
          ),
          p: ({ children }) => (
            <p className="mb-2.5 last:mb-0 leading-relaxed text-slate-300">{children}</p>
          ),
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 text-base font-bold text-slate-100">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-3.5 mb-2 text-sm font-semibold text-slate-100">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 mb-1.5 text-xs font-semibold uppercase tracking-wider text-accent">{children}</h3>
          ),
          ul: ({ children }) => (
            <ul className="my-2.5 ml-4 list-disc space-y-1 text-xs text-slate-300">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2.5 ml-4 list-decimal space-y-1 text-xs text-slate-300">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="leading-relaxed">{children}</li>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-100">{children}</strong>
          ),
          code: ({ children, className: codeClass }) => (
            <code className={cn('rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-accent', codeClass)}>
              {children}
            </code>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 border-l-2 border-accent pl-3 text-xs italic text-muted">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-3 border-line" />,
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
