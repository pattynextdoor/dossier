import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { SourceBadge, getSourceColor } from "./SourceBadge";
import type { PipelineResult } from "@/pipeline/types";
import type { SourceType } from "@/types/sources";

interface BriefContentProps {
  ticketId: string;
  result: PipelineResult;
}

const SOURCE_NAMES: Record<string, string> = {
  jira: "Jira",
  github: "GitHub",
  slack: "Slack",
  confluence: "Confluence",
  granola: "Granola",
  linear: "Linear",
};

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function BriefContent({ ticketId, result }: BriefContentProps) {
  const sourcesUsed = result.extractions.map((e) => e.sourceType);
  const generatedAt = new Date().toISOString(); // TODO: persist this in result

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <h1 style={{ fontSize: "20px", fontWeight: 600, color: "var(--ds-primary)" }}>
          {ticketId}
        </h1>

        {/* Source badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {sourcesUsed.map((src: SourceType) => (
            <SourceBadge
              key={src}
              name={SOURCE_NAMES[src] ?? src}
              color={getSourceColor(src)}
              status="done"
            />
          ))}
        </div>

        {/* Meta line */}
        <div className="flex items-center gap-3" style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
          <span>Generated {formatTimeAgo(generatedAt)}</span>
          <span>|</span>
          <span>{result.tokenUsage.total.toLocaleString()} tokens</span>
          <span>|</span>
          <span>{(result.generationTimeMs / 1000).toFixed(1)}s</span>
        </div>
      </div>

      {/* Brief body — rendered markdown */}
      <div className="brief-markdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h1 style={{ fontSize: "18px", fontWeight: 600, color: "var(--ds-primary)", margin: "24px 0 8px" }}>
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--ds-primary)", margin: "20px 0 8px" }}>
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 style={{ fontSize: "14px", fontWeight: 600, color: "var(--ds-primary)", margin: "16px 0 6px" }}>
                {children}
              </h3>
            ),
            p: ({ children }) => (
              <p style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--body)", margin: "8px 0" }}>
                {children}
              </p>
            ),
            ul: ({ children }) => (
              <ul style={{ paddingLeft: "20px", margin: "8px 0", fontSize: "14px", lineHeight: 1.6, color: "var(--body)" }}>
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol style={{ paddingLeft: "20px", margin: "8px 0", fontSize: "14px", lineHeight: 1.6, color: "var(--body)" }}>
                {children}
              </ol>
            ),
            li: ({ children }) => (
              <li style={{ margin: "4px 0" }}>{children}</li>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--jira)", textDecoration: "underline", textUnderlineOffset: "2px" }}
              >
                {children}
              </a>
            ),
            strong: ({ children }) => (
              <strong style={{ color: "var(--ds-primary)", fontWeight: 600 }}>{children}</strong>
            ),
            code: ({ children, className }) => {
              const isBlock = className?.includes("language-");
              if (isBlock) {
                return (
                  <code
                    className="block rounded-md p-3 my-2 overflow-x-auto"
                    style={{
                      background: "var(--card-bg)",
                      border: "1px solid var(--ds-border)",
                      fontSize: "13px",
                      fontFamily: "var(--font-mono)",
                      color: "var(--body)",
                    }}
                  >
                    {children}
                  </code>
                );
              }
              return (
                <code
                  className="rounded px-1 py-0.5"
                  style={{
                    background: "var(--card-bg)",
                    fontSize: "13px",
                    fontFamily: "var(--font-mono)",
                    color: "var(--ds-primary)",
                  }}
                >
                  {children}
                </code>
              );
            },
            table: ({ children }) => (
              <div className="overflow-x-auto my-3">
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "13px",
                    color: "var(--body)",
                  }}
                >
                  {children}
                </table>
              </div>
            ),
            th: ({ children }) => (
              <th
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--ds-border)",
                  color: "var(--ds-primary)",
                  fontWeight: 600,
                  fontSize: "12px",
                }}
              >
                {children}
              </th>
            ),
            td: ({ children }) => (
              <td
                style={{
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--ds-border)",
                }}
              >
                {children}
              </td>
            ),
            blockquote: ({ children }) => (
              <blockquote
                style={{
                  borderLeft: "3px solid var(--ds-border)",
                  paddingLeft: "16px",
                  margin: "12px 0",
                  color: "var(--ds-secondary)",
                  fontStyle: "italic",
                }}
              >
                {children}
              </blockquote>
            ),
            hr: () => (
              <hr style={{ border: "none", borderTop: "1px solid var(--ds-border)", margin: "16px 0" }} />
            ),
          }}
        >
          {result.brief.markdown}
        </ReactMarkdown>
      </div>
    </div>
  );
}
