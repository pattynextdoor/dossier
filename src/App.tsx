import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { ActionBar } from "./components/ActionBar";
import { SettingsPage } from "./components/SettingsPage";
import { AnalyticsPage } from "./components/analytics";

export function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isSettingsPage = location.pathname === "/settings";
  const isBriefPage = location.pathname.startsWith("/brief/");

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
      <Routes>
        <Route path="/" element={<BriefView onCompile={openPalette} />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/brief/:ticketId" element={<BriefView onCompile={openPalette} />} />
      </Routes>
      {/* Home page gets a basic ActionBar; brief pages render their own with data */}
      {!isSettingsPage && !isBriefPage && (
        <ActionBar onCompile={openPalette} />
      )}
    </>
  );
}

export default App;
