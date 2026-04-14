import { useState } from "react";
import { useAuth } from "./context/AuthContext";
import Header from "./components/Header";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";
import NewSession from "./components/NewSession";
import StandupRoom from "./components/StandupRoom";

type View = { page: "dashboard" } | { page: "new" } | { page: "room"; sessionId: number };

export default function App() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>({ page: "dashboard" });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080810] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-2xl shadow-violet-500/30 animate-pulse">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <p className="text-white/30 text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  return (
    <div className="min-h-screen bg-mesh flex flex-col">
      <Header />
      <main className="flex-1 overflow-hidden">
        {view.page === "dashboard" && (
          <Dashboard
            onOpenSession={(id) => setView({ page: "room", sessionId: id })}
            onNewSession={() => setView({ page: "new" })}
          />
        )}
        {view.page === "new" && (
          <NewSession
            onCreated={(id) => setView({ page: "room", sessionId: id })}
            onBack={() => setView({ page: "dashboard" })}
          />
        )}
        {view.page === "room" && (
          <StandupRoom
            sessionId={view.sessionId}
            onBack={() => setView({ page: "dashboard" })}
          />
        )}
      </main>
    </div>
  );
}
