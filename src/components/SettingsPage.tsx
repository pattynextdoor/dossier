import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface SourceCardProps {
  name: string;
  color: string;
}

function SourceCard({ name, color }: SourceCardProps) {
  return (
    <div
      className="flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-block rounded-full"
          style={{
            width: "8px",
            height: "8px",
            backgroundColor: color,
          }}
        />
        <span
          style={{
            fontSize: "14px",
            fontWeight: 500,
            color: "var(--ds-primary)",
          }}
        >
          {name}
        </span>
      </div>
      <span
        style={{
          fontSize: "12px",
          color: "var(--ds-tertiary)",
        }}
      >
        Not connected
      </span>
      <button
        disabled
        className="mt-1 w-full rounded-md px-3 py-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          background: "var(--surface-hover)",
          border: "1px solid var(--ds-border)",
          color: "var(--ds-secondary)",
          fontSize: "12px",
        }}
      >
        Establish secure channel
      </button>
    </div>
  );
}

const SOURCES: SourceCardProps[] = [
  { name: "Jira", color: "var(--jira)" },
  { name: "Linear", color: "var(--linear)" },
  { name: "Slack", color: "var(--slack)" },
  { name: "GitHub", color: "var(--github)" },
  { name: "Confluence", color: "var(--confluence)" },
  { name: "Granola", color: "var(--granola)" },
];

export function SettingsPage() {
  const navigate = useNavigate();

  return (
    <div
      className="mx-auto"
      style={{
        maxWidth: "640px",
        padding: "64px 24px",
      }}
    >
      <button
        onClick={() => navigate("/")}
        className="flex items-center gap-1.5 mb-8 transition-opacity hover:opacity-80"
        style={{
          color: "var(--ds-secondary)",
          fontSize: "13px",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <ArrowLeft size={14} />
        <span>Back</span>
      </button>

      <h1
        className="mb-6"
        style={{
          fontSize: "18px",
          fontWeight: 600,
          color: "var(--ds-primary)",
        }}
      >
        Sources
      </h1>

      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: "repeat(2, 1fr)",
        }}
      >
        {SOURCES.map((source) => (
          <SourceCard key={source.name} {...source} />
        ))}
      </div>
    </div>
  );
}
