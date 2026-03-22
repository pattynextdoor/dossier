import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Toast } from "./Toast";
import { briefToMarkdown } from "@/lib/brief-markdown";
import type { PipelineResult } from "@/pipeline/types";

interface ActionBarProps {
  onCompile: () => void;
  onRegenerate?: () => void;
  briefResult?: PipelineResult | null;
  ticketId?: string;
}

function ShortcutBadge({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="inline-flex"
      style={{
        padding: "1px 5px",
        background: "#111318",
        border: "1px solid var(--ds-border)",
        borderRadius: "3px",
        fontSize: "10px",
        color: "var(--ds-tertiary)",
        fontFamily: "var(--font-mono)",
      }}
    >
      {children}
    </span>
  );
}

export function ActionBar({ onCompile, onRegenerate, briefResult, ticketId }: ActionBarProps) {
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  const copyMarkdown = useCallback(async () => {
    if (!briefResult || !ticketId) return;
    const md = briefToMarkdown(briefResult.brief, ticketId);
    await navigator.clipboard.writeText(md);
    setToast("Markdown copied");
  }, [briefResult, ticketId]);

  const copyAgent = useCallback(async () => {
    if (!briefResult) return;
    await navigator.clipboard.writeText(briefResult.brief.agentFormat);
    setToast("Agent format copied");
  }, [briefResult]);

  const buttonBaseClass =
    "brief-action-btn flex items-center gap-2 px-4 py-2.5 cursor-pointer whitespace-nowrap";
  const buttonTextStyle = {
    fontSize: "12px",
    fontWeight: 500,
  };
  const secondaryStyle = {
    ...buttonTextStyle,
    background: "#0c0e18",
    color: "var(--ds-secondary)",
  };

  return (
    <>
      <Toast
        message={toast ?? ""}
        visible={toast !== null}
        onDone={() => setToast(null)}
      />
      <div
        className="fixed z-50 flex overflow-hidden"
        style={{
          bottom: "20px",
          left: "50%",
          transform: "translateX(-50%)",
          gap: "1px",
          background: "var(--ds-border)",
          borderRadius: "8px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
        }}
      >
        {/* New Brief */}
        <button
          className={`${buttonBaseClass} brief-action-btn-primary`}
          style={{
            ...buttonTextStyle,
            background: "var(--ds-primary)",
            color: "var(--bg)",
          }}
          onClick={onCompile}
        >
          <Plus size={14} strokeWidth={2.5} />
          <span>New Brief</span>
          <ShortcutBadge>Cmd+K</ShortcutBadge>
        </button>

        {/* Copy Markdown */}
        <button
          className={buttonBaseClass}
          style={{
            ...secondaryStyle,
            opacity: briefResult ? 1 : 0.5,
            cursor: briefResult ? "pointer" : "not-allowed",
          }}
          onClick={copyMarkdown}
          disabled={!briefResult}
        >
          <span>Copy Markdown</span>
          <ShortcutBadge>Cmd+C</ShortcutBadge>
        </button>

        {/* Copy for Agent */}
        <button
          className={buttonBaseClass}
          style={{
            ...secondaryStyle,
            opacity: briefResult ? 1 : 0.5,
            cursor: briefResult ? "pointer" : "not-allowed",
          }}
          onClick={copyAgent}
          disabled={!briefResult}
        >
          <span>Copy for Agent</span>
          <ShortcutBadge>Cmd+Shift+C</ShortcutBadge>
        </button>

        {/* Regenerate (only if brief exists) */}
        {onRegenerate && (
          <button
            className={buttonBaseClass}
            style={secondaryStyle}
            onClick={onRegenerate}
          >
            <span>Regenerate</span>
          </button>
        )}

        {/* Analytics */}
        <button
          className={buttonBaseClass}
          style={secondaryStyle}
          onClick={() => navigate("/analytics")}
        >
          <span>Analytics</span>
          <ShortcutBadge>Cmd+Shift+A</ShortcutBadge>
        </button>

        {/* Sources */}
        <button
          className={buttonBaseClass}
          style={secondaryStyle}
          onClick={() => navigate("/settings")}
        >
          <span>Sources</span>
          <ShortcutBadge>Cmd+,</ShortcutBadge>
        </button>
      </div>
    </>
  );
}
