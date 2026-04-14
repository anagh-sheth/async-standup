import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { useStandupSocket } from "../hooks/useStandupSocket";
import { AGENTS, Session, AgentResponse } from "../types";
import { api } from "../utils/api";
import AgentCard from "./AgentCard";
import JudgePanel from "./JudgePanel";

interface Props {
  sessionId: number;
  onBack: () => void;
}

export default function StandupRoom({ sessionId, onBack }: Props) {
  const { token } = useAuth();
  const [session, setSession] = useState<Session | null>(null);
  const [activeTab, setActiveTab] = useState<number>(1);
  const [reply, setReply] = useState("");

  const stream = useStandupSocket(sessionId, token);

  useEffect(() => {
    api.getSession(sessionId).then(setSession);
  }, [sessionId]);

  useEffect(() => {
    if (stream.currentRound > 0) setActiveTab(stream.currentRound);
  }, [stream.currentRound]);

  const agentContent = useMemo(() => {
    const content: Record<string, { text: string; score: number }> = {};
    const streamData =
      activeTab === 1 ? stream.round1
      : activeTab === 2 ? stream.round2
      : activeTab >= 4 ? (stream.extraRounds[activeTab] || {})
      : {};

    for (const agent of AGENTS) {
      const streamText = streamData[agent.key] || "";
      const dbResp = session?.responses?.find(
        (r: AgentResponse) => r.agent_role === agent.key && r.round_number === activeTab
      );
      content[agent.key] = {
        text: streamText || dbResp?.content || "",
        score: dbResp?.skepticism_score ?? 0.5,
      };
    }
    return content;
  }, [activeTab, stream.round1, stream.round2, stream.extraRounds, session]);

  const judgeContent = stream.judge || session?.judge_summary || "";
  const isRunning = stream.status === "starting" || stream.status === "processing_reply";
  const isStreamingRound = stream.currentRound === activeTab && isRunning;

  const availableRounds = useMemo(() => {
    const rounds = [1, 2];
    if (judgeContent) rounds.push(3);
    const extraRoundNums = Object.keys(stream.extraRounds).map(Number);
    const dbExtras = (session?.responses || [])
      .filter((r: AgentResponse) => r.round_number > 3)
      .map((r: AgentResponse) => r.round_number);
    [...new Set([...extraRoundNums, ...dbExtras])].sort().forEach(r => rounds.push(r));
    return rounds;
  }, [judgeContent, stream.extraRounds, session]);

  const handleReply = () => {
    if (!reply.trim()) return;
    stream.sendReply(reply);
    setReply("");
  };

  const statusLabel = {
    starting: "Standup in progress",
    completed: "Review complete",
    already_completed: "Previously completed",
    processing_reply: "Agents responding",
    idle: "Connecting",
    reply_complete: "Reply complete",
  }[stream.status] ?? stream.status;

  const tabLabel = (r: number) =>
    r === 1 ? "Round 1" : r === 2 ? "Round 2" : r === 3 ? "Judge Summary" : `Follow-up ${r - 3}`;

  return (
    <div className="flex flex-col h-[calc(100vh-53px)] overflow-hidden">
      {/* Top bar */}
      <div className="px-6 py-3.5 border-b border-white/[0.06] bg-[#080810]/60 backdrop-blur-sm flex items-center gap-4 shrink-0">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-white/30 hover:text-white/70 hover:bg-white/5 transition-all"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-white text-sm truncate">{session?.title || "Loading..."}</h2>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={`w-1.5 h-1.5 rounded-full ${stream.connected ? "bg-emerald-400" : "bg-white/20"} ${isRunning ? "animate-pulse" : ""}`} />
            <span className="text-xs text-white/30">{statusLabel}</span>
          </div>
        </div>

        {/* Round progress indicator */}
        <div className="hidden sm:flex items-center gap-1.5">
          {[1, 2, 3].map((r) => (
            <div
              key={r}
              className="flex items-center gap-1"
            >
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                  stream.currentRound >= r || (!isRunning && availableRounds.includes(r))
                    ? "bg-violet-600 text-white"
                    : "bg-white/5 text-white/20"
                }`}
              >
                {r === 3 ? "J" : r}
              </div>
              {r < 3 && <div className={`w-4 h-px ${stream.currentRound > r ? "bg-violet-600" : "bg-white/10"}`} />}
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 pt-4 flex gap-1 shrink-0 border-b border-white/[0.04] bg-[#080810]/40">
        {availableRounds.map((r) => (
          <button
            key={r}
            onClick={() => setActiveTab(r)}
            className={`px-4 py-2 text-xs font-medium rounded-t-lg transition-all relative ${
              activeTab === r
                ? "text-white bg-white/[0.06] border border-b-0 border-white/[0.08]"
                : "text-white/30 hover:text-white/60"
            }`}
          >
            {tabLabel(r)}
            {stream.currentRound === r && isRunning && (
              <span className="absolute top-1.5 right-1.5 w-1 h-1 rounded-full bg-blue-400 animate-pulse" />
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 3 ? (
          <JudgePanel
            content={judgeContent}
            isStreaming={stream.currentRound === 3 && isRunning}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {AGENTS.map((agent) => (
              <AgentCard
                key={agent.key}
                persona={agent}
                content={agentContent[agent.key]?.text || ""}
                isStreaming={isStreamingRound && !!agentContent[agent.key]?.text}
                skepticismScore={agentContent[agent.key]?.score}
              />
            ))}
          </div>
        )}
      </div>

      {/* Reply bar */}
      <div className="px-6 py-4 border-t border-white/[0.06] bg-[#080810]/80 backdrop-blur-sm shrink-0">
        <div className="flex gap-3 max-w-4xl mx-auto">
          <div className="flex-1 relative">
            <input
              type="text"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleReply()}
              placeholder="Reply to the agents to trigger another round..."
              disabled={isRunning}
              className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/20 text-sm focus:outline-none focus:border-violet-500/50 transition-all disabled:opacity-40"
            />
          </div>
          <button
            onClick={handleReply}
            disabled={!reply.trim() || isRunning}
            className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold rounded-xl transition-all shadow-lg shadow-violet-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
