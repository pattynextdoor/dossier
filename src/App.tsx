import { useState, useEffect } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { AppRail } from "./components/AppRail";
import { SettingsPage } from "./components/SettingsPage";
import { AnalyticsPage } from "./components/analytics";

export function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navigate = useNavigate();

  const openPalette = () => setCommandPaletteOpen(true);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        navigate("/settings");
      }
      if (e.metaKey && e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        navigate("/analytics");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate]);

  return (
    <>
      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
      <AppRail onNewBrief={openPalette} />
      <div style={{ marginLeft: '48px', minHeight: '100vh', background: 'var(--bg)' }}>
        <Routes>
          <Route path="/" element={<BriefView />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/brief/:ticketId" element={<BriefView />} />
        </Routes>
      </div>
    </>
  );
}

export default App;
