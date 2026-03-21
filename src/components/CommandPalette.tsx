import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandInput, CommandList } from "@/components/ui/command";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const [ticketId, setTicketId] = useState("");
  const navigate = useNavigate();

  const handleSubmit = useCallback(() => {
    const trimmed = ticketId.trim();
    if (!trimmed) return;
    onOpenChange(false);
    navigate(`/brief/${encodeURIComponent(trimmed)}`);
    setTicketId("");
  }, [ticketId, navigate, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[22vh] translate-y-0 p-0 max-w-[520px] border-[var(--ds-border)] rounded-[10px] overflow-hidden"
        style={{
          background: "#0c0e18",
          boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
        }}
        // Remove the default close button by intercepting pointer events
        onPointerDownOutside={() => onOpenChange(false)}
      >
        <VisuallyHidden>
          <DialogTitle>Command Palette</DialogTitle>
        </VisuallyHidden>
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Enter ticket ID..."
            value={ticketId}
            onValueChange={setTicketId}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            className="h-12 border-none bg-transparent text-[15px]"
            style={{ color: "var(--ds-primary)" }}
          />
          {/* Empty list to satisfy cmdk structure */}
          <CommandList className="max-h-0 p-0" />
          <div
            className="px-4 py-3"
            style={{
              borderTop: "1px solid var(--ds-border)",
              fontFamily: "var(--font-mono)",
              fontSize: "11px",
              color: "var(--ds-tertiary)",
            }}
          >
            Enter a ticket ID to compile a brief
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
