import { Routes, Route } from "react-router-dom";

function BriefView() {
  return <div>Brief view placeholder</div>;
}

function SettingsPage() {
  return <div>Settings placeholder</div>;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<BriefView />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/brief/:ticketId" element={<BriefView />} />
    </Routes>
  );
}

export default App;
