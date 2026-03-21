import { useEffect, useState } from "react";

interface ToastProps {
  message: string;
  visible: boolean;
  onDone: () => void;
  duration?: number;
}

export function Toast({ message, visible, onDone, duration = 2000 }: ToastProps) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (visible) {
      setShow(true);
      const timer = setTimeout(() => {
        setShow(false);
        setTimeout(onDone, 200); // wait for fade-out
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [visible, duration, onDone]);

  if (!visible && !show) return null;

  return (
    <div
      className="fixed z-[100] flex items-center gap-2 px-4 py-2 rounded-md pointer-events-none"
      style={{
        bottom: "80px",
        left: "50%",
        transform: "translateX(-50%)",
        background: "#1a1c24",
        border: "1px solid var(--ds-border)",
        color: "var(--ds-primary)",
        fontSize: "13px",
        fontWeight: 500,
        opacity: show ? 1 : 0,
        transition: "opacity 200ms ease",
      }}
    >
      {message}
    </div>
  );
}
