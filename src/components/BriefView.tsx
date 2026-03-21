import { useParams } from "react-router-dom";

export function BriefView() {
  const { ticketId } = useParams<{ ticketId: string }>();

  if (!ticketId) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-3">
        <p
          className="text-sm"
          style={{ color: "var(--ds-secondary)", fontSize: "14px" }}
        >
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
      </div>
    );
  }

  return (
    <div
      className="mx-auto"
      style={{
        maxWidth: "640px",
        padding: "64px 24px 140px",
      }}
    >
      <p style={{ color: "var(--ds-secondary)", fontSize: "14px" }}>
        Compiling brief for {ticketId}...
      </p>
    </div>
  );
}
