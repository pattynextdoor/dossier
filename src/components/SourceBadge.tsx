import { Loader2, Check, X } from "lucide-react";

type BadgeStatus = "pending" | "loading" | "done" | "error";

interface SourceBadgeProps {
  name: string;
  color: string;
  status: BadgeStatus;
  detail?: string; // e.g., "12 items"
}

const SOURCE_COLORS: Record<string, string> = {
  jira: "var(--jira)",
  github: "var(--github)",
  slack: "var(--slack)",
  confluence: "var(--confluence)",
  granola: "var(--granola)",
  linear: "var(--linear)",
};

export function getSourceColor(sourceId: string): string {
  return SOURCE_COLORS[sourceId] ?? "var(--ds-tertiary)";
}

export function SourceBadge({ name, color, status, detail }: SourceBadgeProps) {
  return (
    <div
      className="brief-source-badge flex items-center gap-2 px-3 py-1.5 rounded-md"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        '--badge-color': color,
      } as React.CSSProperties}
    >
      <span
        className="inline-block rounded-full"
        style={{ width: "6px", height: "6px", backgroundColor: color }}
      />
      <span style={{ fontSize: "12px", color: "var(--ds-secondary)" }}>{name}</span>
      {status === "loading" && (
        <Loader2 size={12} className="animate-spin" style={{ color: "var(--ds-tertiary)" }} />
      )}
      {status === "done" && (
        <Check size={12} style={{ color: "var(--success)" }} />
      )}
      {status === "error" && (
        <X size={12} style={{ color: "var(--destructive)" }} />
      )}
      {detail && (
        <span style={{ fontSize: "10px", color: "var(--ds-tertiary)" }}>{detail}</span>
      )}
    </div>
  );
}
