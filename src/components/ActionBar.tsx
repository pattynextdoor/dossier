import { useNavigate } from "react-router-dom";

interface ActionBarProps {
  onCompile: () => void;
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

export function ActionBar({ onCompile }: ActionBarProps) {
  const navigate = useNavigate();

  const buttonBaseClass =
    "flex items-center gap-2 px-4 py-2.5 cursor-pointer transition-opacity hover:opacity-80";
  const buttonTextStyle = {
    fontSize: "12px",
    fontWeight: 500,
  };

  return (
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
      {/* Compile Brief - primary */}
      <button
        className={buttonBaseClass}
        style={{
          ...buttonTextStyle,
          background: "var(--ds-primary)",
          color: "var(--bg)",
        }}
        onClick={onCompile}
      >
        <span>Compile Brief</span>
        <ShortcutBadge>Cmd+K</ShortcutBadge>
      </button>

      {/* Copy for Agent - secondary */}
      <button
        className={buttonBaseClass}
        style={{
          ...buttonTextStyle,
          background: "#0c0e18",
          color: "var(--ds-secondary)",
        }}
        onClick={() => {
          /* placeholder */
        }}
      >
        <span>Copy for Agent</span>
        <ShortcutBadge>Cmd+Shift+C</ShortcutBadge>
      </button>

      {/* Sources - secondary */}
      <button
        className={buttonBaseClass}
        style={{
          ...buttonTextStyle,
          background: "#0c0e18",
          color: "var(--ds-secondary)",
        }}
        onClick={() => navigate("/settings")}
      >
        <span>Sources</span>
        <ShortcutBadge>Cmd+,</ShortcutBadge>
      </button>
    </div>
  );
}
