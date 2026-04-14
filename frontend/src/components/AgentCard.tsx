import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AgentPersona } from "../types";
import SkepticismMeter from "./SkepticismMeter";

interface Props {
  persona: AgentPersona;
  content: string;
  isStreaming: boolean;
  skepticismScore?: number;
}

function extractSkepticism(text: string): number | null {
  const match = text.match(/\*\*Skepticism.*?\*\*[\s:]*(\d*\.?\d+)/i);
  return match ? Math.min(Math.max(parseFloat(match[1]), 0), 1) : null;
}

export default function AgentCard({ persona, content, isStreaming, skepticismScore }: Props) {
  const score = skepticismScore ?? extractSkepticism(content) ?? 0.5;
  const isEmpty = !content;

  return (
    <div className="glass rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:border-white/12"
      style={{ borderColor: isStreaming ? `${persona.color}30` : undefined }}
    >
      {/* Streaming glow bar */}
      {isStreaming && (
        <div
          className="h-0.5 w-full"
          style={{
            background: `linear-gradient(90deg, transparent, ${persona.color}, transparent)`,
            animation: "shimmer 2s infinite",
          }}
        />
      )}

      {/* Header */}
      <div className="px-4 py-3.5 flex items-center gap-3 border-b border-white/[0.05]">
        <div className="relative shrink-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold"
            style={{
              background: `linear-gradient(135deg, ${persona.color}33, ${persona.color}15)`,
              border: `1px solid ${persona.color}35`,
              color: persona.color,
            }}
          >
            {persona.avatar}
          </div>
          {isStreaming && (
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#080810] bg-blue-400 animate-pulse" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white truncate">{persona.name}</div>
          <div className="text-xs text-white/35">{persona.role}</div>
        </div>

        {isStreaming && (
          <div className="flex gap-1">
            {[0, 150, 300].map((d) => (
              <div key={d} className="w-1 h-1 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
            ))}
          </div>
        )}
      </div>

      {/* Skepticism meter */}
      {!isEmpty && (
        <div className="px-4 pt-3">
          <SkepticismMeter score={score} size="sm" />
        </div>
      )}

      {/* Content */}
      <div className="px-4 py-3 flex-1 overflow-y-auto max-h-[380px]">
        {isEmpty ? (
          <div className="h-24 flex items-center justify-center">
            <p className="text-white/15 text-xs italic">Waiting to review...</p>
          </div>
        ) : (
          <div className={`prose-standup ${isStreaming ? "typing-cursor" : ""}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
