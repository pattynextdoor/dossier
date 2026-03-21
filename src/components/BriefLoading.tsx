import { SourceBadge, getSourceColor } from "./SourceBadge";
import type { SourceType } from "@/types/sources";

interface SourceStatus {
  sourceType: SourceType;
  status: "pending" | "loading" | "done" | "error";
  detail?: string;
}

interface BriefLoadingProps {
  ticketId: string;
  stage: string;
  sources: SourceStatus[];
}

const SOURCE_NAMES: Record<string, string> = {
  jira: "Jira",
  github: "GitHub",
  slack: "Slack",
  confluence: "Confluence",
  granola: "Granola",
  linear: "Linear",
};

const STAGE_MESSAGES: Record<string, string> = {
  initializing: "Preparing intelligence briefing...",
  "fetching:jira": "Establishing contact with Jira...",
  "fetching:github": "Establishing contact with GitHub...",
  "fetching:slack": "Establishing contact with Slack...",
  preprocessing: "Sources acquired. Preparing extraction...",
  "extracting:jira": "Extracting key facts from Jira...",
  "extracting:github": "Extracting key facts from GitHub...",
  "extracting:slack": "Extracting key facts from Slack...",
  reconciling: "Cross-referencing sources...",
  generating: "Compiling your dossier...",
};

function getStageMessage(stage: string): string {
  return STAGE_MESSAGES[stage] ?? stage;
}

export function BriefLoading({ ticketId, stage, sources }: BriefLoadingProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-8" style={{ minHeight: "60vh" }}>
      {/* Dossier icon with pulse */}
      <div className="relative flex items-center justify-center">
        <div
          className="rounded-lg"
          style={{
            width: "64px",
            height: "80px",
            background: "var(--card-bg)",
            border: "2px solid var(--ds-border)",
            position: "relative",
            animation: "dossier-pulse 2s ease-in-out infinite",
          }}
        >
          {/* Folder tab */}
          <div
            style={{
              position: "absolute",
              top: "-8px",
              left: "8px",
              width: "24px",
              height: "8px",
              background: "var(--card-bg)",
              border: "2px solid var(--ds-border)",
              borderBottom: "none",
              borderRadius: "4px 4px 0 0",
            }}
          />
          {/* Lines inside the folder */}
          <div className="flex flex-col gap-1.5 p-3 pt-4">
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "100%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "75%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "85%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "60%" }} />
          </div>
        </div>
      </div>

      {/* Ticket ID */}
      <div className="text-center">
        <p
          className="font-mono"
          style={{
            fontSize: "13px",
            color: "var(--ds-tertiary)",
            letterSpacing: "0.05em",
          }}
        >
          DOSSIER: {ticketId}
        </p>
      </div>

      {/* Status message */}
      <p
        style={{
          fontSize: "14px",
          color: "var(--ds-secondary)",
          transition: "opacity 300ms ease",
        }}
      >
        {getStageMessage(stage)}
      </p>

      {/* Source badges */}
      {sources.length > 0 && (
        <div className="flex items-center gap-2">
          {sources.map((src) => (
            <SourceBadge
              key={src.sourceType}
              name={SOURCE_NAMES[src.sourceType] ?? src.sourceType}
              color={getSourceColor(src.sourceType)}
              status={src.status}
              detail={src.detail}
            />
          ))}
        </div>
      )}
    </div>
  );
}
