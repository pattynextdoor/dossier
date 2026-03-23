import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { DEMO_TICKET_ID } from "@/lib/demo-scenario";
import { LoadingOverlay } from "./LoadingOverlay";
import { UpgradeModal } from "./UpgradeModal";
import { BriefContent } from "./BriefContent";
import { BriefToolbar } from "./BriefToolbar";
import { ParticleConstellation } from "./ParticleConstellation";
import { RecentBriefs } from "./RecentBriefs";

export function BriefView() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const { status, result, stage, error, retry } = useBrief(ticketId);

  const [quotaExceeded, setQuotaExceeded] = useState<{
    used: number;
    limit: number;
    resetsAt: string;
  } | null>(null);
  const [progress, setProgress] = useState(0);
  const [activeSources, setActiveSources] = useState<string[]>([]);
  const stageHistoryRef = useRef<string[]>([]);
  const wasLoading = useRef(false);

  // Track if we went through loading
  useEffect(() => {
    if (status === 'loading') wasLoading.current = true;
  }, [status]);

  // Compute progress and active sources from stage changes
  useEffect(() => {
    if (!stage) return;
    if (stageHistoryRef.current[stageHistoryRef.current.length - 1] === stage) return;

    stageHistoryRef.current.push(stage);
    const history = stageHistoryRef.current;

    const fetchCount = history.filter((s) => s.startsWith('fetching:')).length;
    const extractCount = history.filter((s) => s.startsWith('extracting:')).length;
    let p = 0;
    if (stage === 'completing') p = 1;
    else if (stage === 'generating') p = 0.9;
    else if (stage === 'reconciling') p = 0.7;
    else if (stage.startsWith('extracting:')) p = 0.3 + Math.min(0.3, extractCount * 0.15);
    else if (stage === 'preprocessing') p = 0.25;
    else if (stage.startsWith('fetching:')) p = 0.1 + Math.min(0.1, fetchCount * 0.05);
    else if (stage === 'initializing') p = 0.05;
    setProgress((prev) => Math.max(prev, p));

    const fetchMatch = stage.match(/^fetching:(.+)$/);
    if (fetchMatch) {
      setActiveSources((prev) =>
        prev.includes(fetchMatch[1]) ? prev : [...prev, fetchMatch[1]],
      );
    }
  }, [stage]);

  // Parse QUOTA_EXCEEDED error into structured state for UpgradeModal
  useEffect(() => {
    if (!error) {
      setQuotaExceeded(null);
      return;
    }
    const match = error.match(/QUOTA_EXCEEDED:(\d+):(\d+):(.+)/);
    if (match) {
      setQuotaExceeded({
        used: parseInt(match[1], 10),
        limit: parseInt(match[2], 10),
        resetsAt: match[3],
      });
    }
  }, [error]);

  // Reset state on ticket change
  useEffect(() => {
    setQuotaExceeded(null);
    setProgress(0);
    setActiveSources([]);
    stageHistoryRef.current = [];
    wasLoading.current = false;
  }, [ticketId]);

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
      <div className="relative h-screen" style={{ background: 'var(--bg)' }}>
        <ParticleConstellation
          mode="loading"
          progress={progress}
          activeSources={activeSources}
        />
        <LoadingOverlay ticketId={ticketId} stage={stage} />
      </div>
    );
  }

  if (quotaExceeded) {
    return (
      <UpgradeModal
        used={quotaExceeded.used}
        limit={quotaExceeded.limit}
        resetsAt={quotaExceeded.resetsAt}
        onDismiss={() => {
          setQuotaExceeded(null);
          navigate('/');
        }}
      />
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
      </div>
    );
  }

  if (status === "complete" && result) {
    // If we came from loading, fade the brief in via CSS animation.
    // If cached (no loading phase), render instantly.
    const animate = wasLoading.current;
    return (
      <div
        className="mx-auto"
        style={{
          maxWidth: "720px",
          padding: "64px 24px 24px",
          ...(animate ? { animation: 'brief-fade-in 600ms ease both' } : {}),
        }}
      >
        <BriefToolbar result={result} ticketId={ticketId} onRegenerate={retry} />
        <BriefContent ticketId={ticketId} result={result} />
      </div>
    );
  }

  return null;
}
