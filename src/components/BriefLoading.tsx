import { useState, useEffect, useRef } from 'react';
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

/** Maps pipeline stage strings to progress bar percentage (0-100).
 *  Uses the full stage history so progress increments as each source completes. */
function getStageProgress(stage: string, stageHistory: string[]): number {
  const fetchCount = stageHistory.filter((s) => s.startsWith('fetching:')).length;
  const extractCount = stageHistory.filter((s) => s.startsWith('extracting:')).length;

  if (stage === 'completing') return 100;
  if (stage === 'generating') return 90;
  if (stage === 'reconciling') return 70;
  if (stage.startsWith('extracting:')) return 30 + Math.min(30, extractCount * 15);
  if (stage === 'preprocessing') return 25;
  if (stage.startsWith('fetching:')) return 10 + Math.min(10, fetchCount * 5);
  if (stage === 'initializing') return 5;
  return 0;
}

const STAGE_LOG_LINES: Record<string, string> = {
  initializing: '> INITIALIZING SECURE BRIEFING PROTOCOL...',
  'fetching:jira': '> ESTABLISHING CONTACT... Jira',
  'fetching:github': '> ESTABLISHING CONTACT... GitHub',
  'fetching:slack': '> ESTABLISHING CONTACT... Slack',
  preprocessing: '> ALL SOURCES ACQUIRED. Preparing extraction...',
  'extracting:jira': '> RUNNING EXTRACTION PROTOCOL... Jira',
  'extracting:github': '> RUNNING EXTRACTION PROTOCOL... GitHub',
  'extracting:slack': '> RUNNING EXTRACTION PROTOCOL... Slack',
  reconciling: '> CROSS-REFERENCING INTELLIGENCE...',
  generating: '> COMPILING FINAL DOSSIER...',
  completing: '> BRIEFING COMPLETE.',
};

const FLAVOR_LINES = [
  '> Scanning commit history for anomalies...',
  '> Checking for contradictions in the record...',
  '> Correlating timestamps across sources...',
  '> Verifying personnel identities...',
  '> Analyzing discussion sentiment...',
  '> Cross-checking review approvals...',
  '> Mapping stakeholder connections...',
  '> Evaluating priority signals...',
  '> Parsing technical specifications...',
  '> Reviewing decision audit trail...',
  '> Indexing related discussions...',
  '> Assessing implementation risk factors...',
  '> Triangulating status reports...',
  '> Decoding architectural decisions...',
  '> Cataloging open questions...',
];

export function BriefLoading({ ticketId, stage, sources }: BriefLoadingProps) {
  const [logLines, setLogLines] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [typingLine, setTypingLine] = useState('');
  const [typingIndex, setTypingIndex] = useState(0);
  const [lineQueue, setLineQueue] = useState<string[]>([]);
  const flavorIndexRef = useRef(0);
  const flavorOrderRef = useRef<number[]>([]);
  const lastStageRef = useRef('');
  const typingLineRef = useRef('');
  const stageHistoryRef = useRef<string[]>([]);

  // Initialize shuffled flavor order once
  useEffect(() => {
    const indices = Array.from({ length: FLAVOR_LINES.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    flavorOrderRef.current = indices;
  }, []);

  // Track stage changes: update history, progress, and queue log lines
  useEffect(() => {
    if (stage && stage !== lastStageRef.current) {
      lastStageRef.current = stage;

      // Update stage history and derive progress from the cumulative list
      stageHistoryRef.current = [...stageHistoryRef.current, stage];
      setProgress((prev) =>
        Math.max(prev, getStageProgress(stage, stageHistoryRef.current)),
      );

      // Queue the log line instead of overwriting the current typing line
      const line = STAGE_LOG_LINES[stage];
      if (line) {
        setLineQueue((prev) => [...prev, line]);
      }
    }
  }, [stage]);

  // Dequeue next line when the typewriter is idle
  useEffect(() => {
    if (typingLine || lineQueue.length === 0) return;
    const [next, ...rest] = lineQueue;
    setLineQueue(rest);
    setTypingLine(next);
    typingLineRef.current = next;
    setTypingIndex(0);
  }, [typingLine, lineQueue]);

  // Typewriter effect: type out current line character by character
  useEffect(() => {
    if (!typingLine || typingIndex >= typingLine.length) {
      if (typingLine && typingIndex >= typingLine.length) {
        setLogLines((prev) => [...prev.slice(-4), typingLine]);
        setTypingLine('');
        typingLineRef.current = '';
        setTypingIndex(0);
      }
      return;
    }

    const timer = setTimeout(() => {
      setTypingIndex((i) => i + 1);
    }, 25);

    return () => clearTimeout(timer);
  }, [typingLine, typingIndex]);

  // Flavor line interval -- add filler lines every 3-4s during long waits.
  // Uses typingLineRef so the interval is stable (no reset on every keystroke).
  useEffect(() => {
    const interval = setInterval(() => {
      if (typingLineRef.current) return;

      const order = flavorOrderRef.current;
      if (flavorIndexRef.current >= order.length) return;

      const nextFlavor = FLAVOR_LINES[order[flavorIndexRef.current]];
      flavorIndexRef.current += 1;

      setTypingLine(nextFlavor);
      typingLineRef.current = nextFlavor;
      setTypingIndex(0);
    }, 3500);

    return () => clearInterval(interval);
  }, []);

  const visibleTyping = typingLine.slice(0, typingIndex);

  return (
    <div className="flex flex-col items-center justify-center gap-6" style={{ minHeight: "60vh" }}>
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
          <div className="flex flex-col gap-1.5 p-3 pt-4">
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "100%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "75%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "85%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "60%" }} />
          </div>
        </div>
      </div>

      {/* Ticket ID */}
      <p
        className="font-mono text-center"
        style={{
          fontSize: "13px",
          color: "var(--ds-tertiary)",
          letterSpacing: "0.05em",
        }}
      >
        DOSSIER: {ticketId}
      </p>

      {/* Progress bar */}
      <div
        style={{
          width: "320px",
          maxWidth: "100%",
          height: "2px",
          background: "var(--ds-border)",
          borderRadius: "1px",
          overflow: "visible",
          position: "relative",
          animation: progress === 100 ? "progress-flash 600ms ease-out forwards" : "none",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress}%`,
            background: progress === 100 ? "var(--ds-primary)" : "var(--ds-secondary)",
            borderRadius: "1px",
            transition: progress === 100 ? "width 300ms ease, background 300ms ease" : "width 500ms ease",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)",
              animation: "progress-shimmer 2s ease-in-out infinite",
            }}
          />
        </div>
      </div>

      {/* Typewriter log */}
      <div
        className="font-mono"
        style={{
          width: "380px",
          maxWidth: "100%",
          minHeight: "100px",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "11px",
          color: "var(--ds-tertiary)",
          lineHeight: 1.6,
        }}
      >
        {logLines.map((line, i) => (
          <div
            key={`${i}-${line}`}
            style={{
              opacity: Math.max(0.3, (i + 1) / logLines.length),
              transition: "opacity 300ms ease",
            }}
          >
            {line}
          </div>
        ))}
        {visibleTyping && (
          <div style={{ opacity: 1 }}>
            {visibleTyping}
            <span style={{ animation: "cursor-blink 1s step-end infinite" }}>_</span>
          </div>
        )}
      </div>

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
