import { useParams, useNavigate } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { DEMO_TICKET_ID } from "@/lib/demo-scenario";
import { BriefLoading } from "./BriefLoading";
import { BriefContent } from "./BriefContent";
import { ActionBar } from "./ActionBar";
import { ParticleConstellation } from "./ParticleConstellation";
import { RecentBriefs } from "./RecentBriefs";

interface BriefViewProps {
  onCompile: () => void;
}

export function BriefView({ onCompile }: BriefViewProps) {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const { status, result, stage, sources, error, retry } = useBrief(ticketId);

  if (!ticketId) {
    return (
      <div className="relative h-screen">
        <ParticleConstellation />
        <div className="relative z-10 flex flex-col items-center justify-center h-full gap-3" style={{ paddingTop: "12vh" }}>
          <p className="text-sm" style={{ color: "var(--ds-secondary)", fontSize: "14px" }}>
            Enter a ticket ID to get started
          </p>
          <kbd
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded"
            style={{
              background: "#111318",
              border: "1px solid var(--ds-border)",
              borderRadius: "3px",
              fontSize: "11px",
              color: "var(--ds-tertiary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            Cmd+K
          </kbd>
          <button
            onClick={() => navigate(`/brief/${DEMO_TICKET_ID}`)}
            className="mt-4 transition-opacity hover:opacity-80"
            style={{
              background: "none",
              border: "none",
              color: "var(--ds-tertiary)",
              fontSize: "12px",
              cursor: "pointer",
              padding: 0,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            or try with sample data
          </button>
          <RecentBriefs />
        </div>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefLoading ticketId={ticketId} stage={stage} sources={sources} />
        <ActionBar onCompile={onCompile} ticketId={ticketId} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex flex-col items-center justify-center gap-4" style={{ minHeight: "60vh" }}>
        <div
          className="rounded-lg p-6 text-center"
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--ds-border)",
            maxWidth: "400px",
          }}
        >
          <p style={{ fontSize: "14px", color: "var(--ds-primary)", fontWeight: 500, marginBottom: "8px" }}>
            Brief compilation failed
          </p>
          <p style={{ fontSize: "13px", color: "var(--ds-secondary)", marginBottom: "16px" }}>
            {error}
          </p>
          <button
            onClick={retry}
            className="rounded-md px-4 py-2 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              background: "var(--ds-primary)",
              color: "var(--bg)",
              cursor: "pointer",
              border: "none",
            }}
          >
            Try again
          </button>
        </div>
        <ActionBar onCompile={onCompile} ticketId={ticketId} />
      </div>
    );
  }

  if (status === "complete" && result) {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefContent ticketId={ticketId} result={result} />
        <ActionBar onCompile={onCompile} onRegenerate={retry} briefResult={result} ticketId={ticketId} />
      </div>
    );
  }

  return null;
}
