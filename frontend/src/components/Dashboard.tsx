import { useState, useEffect } from "react";
import { api } from "../utils/api";
import { SessionListItem } from "../types";

interface Props {
  onOpenSession: (id: number) => void;
  onNewSession: () => void;
}

const statusConfig: Record<string, { label: string; dot: string; text: string; bg: string }> = {
  pending:   { label: "Pending",   dot: "bg-white/30",    text: "text-white/50",   bg: "bg-white/5 border-white/10" },
  running:   { label: "Running",   dot: "bg-blue-400",    text: "text-blue-400",   bg: "bg-blue-500/10 border-blue-500/20" },
  completed: { label: "Complete",  dot: "bg-emerald-400", text: "text-emerald-400",bg: "bg-emerald-500/10 border-emerald-500/20" },
};

export default function Dashboard({ onOpenSession, onNewSession }: Props) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listSessions().then(setSessions).finally(() => setLoading(false));
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    await api.deleteSession(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  const formatTime = (d: string) =>
    new Date(d).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      {/* Header */}
      <div className="flex items-start justify-between mb-10">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Design Reviews</h2>
          <p className="text-white/40 text-sm">Submit a spec, let the AI engineering team tear it apart.</p>
        </div>
        <button
          onClick={onNewSession}
          className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold rounded-lg transition-all shadow-lg shadow-violet-500/20"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          New Review
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="glass rounded-xl h-20 animate-pulse" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="glass rounded-2xl p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-5">
            <svg className="w-7 h-7 text-white/20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-white mb-2">No reviews yet</h3>
          <p className="text-white/30 text-sm mb-6 max-w-xs mx-auto">
            Paste a design doc and five AI senior engineers will review it live.
          </p>
          <button
            onClick={onNewSession}
            className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold rounded-lg transition-all shadow-lg shadow-violet-500/20"
          >
            Start your first review
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => {
            const cfg = statusConfig[s.status] || statusConfig.pending;
            return (
              <div
                key={s.id}
                onClick={() => onOpenSession(s.id)}
                className="glass glass-hover rounded-xl px-5 py-4 flex items-center gap-4 cursor-pointer group"
              >
                {/* Icon */}
                <div className="w-9 h-9 rounded-lg bg-white/5 border border-white/8 flex items-center justify-center shrink-0 group-hover:border-white/15 transition-colors">
                  <svg className="w-4 h-4 text-white/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>

                {/* Title + date */}
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-white text-sm truncate group-hover:text-white transition-colors">{s.title}</div>
                  <div className="text-xs text-white/30 mt-0.5">{formatDate(s.created_at)} · {formatTime(s.created_at)}</div>
                </div>

                {/* Status badge */}
                <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${cfg.bg} ${cfg.text}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${s.status === 'running' ? 'animate-pulse' : ''}`} />
                  {cfg.label}
                </div>

                {/* Delete */}
                <button
                  onClick={(e) => handleDelete(e, s.id)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-white/20 hover:text-red-400 hover:bg-red-500/10 transition-all"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>

                {/* Arrow */}
                <svg className="w-4 h-4 text-white/15 group-hover:text-white/30 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
