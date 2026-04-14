import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Props {
  content: string;
  isStreaming: boolean;
}

function extractVerdict(text: string): { label: string; color: string; bg: string } | null {
  const match = text.match(/Verdict:\s*\*?\*?\s*(APPROVED|BLOCKED|NEEDS REVISION|APPROVED WITH CONDITIONS)/i);
  if (!match) return null;
  const v = match[1].toUpperCase();
  if (v === "APPROVED")                  return { label: "APPROVED",    color: "#10B981", bg: "rgba(16,185,129,0.1)"  };
  if (v === "BLOCKED")                   return { label: "BLOCKED",     color: "#EF4444", bg: "rgba(239,68,68,0.1)"   };
  if (v === "NEEDS REVISION")            return { label: "NEEDS REVISION", color: "#F59E0B", bg: "rgba(245,158,11,0.1)" };
  if (v.includes("CONDITIONS"))          return { label: "CONDITIONAL", color: "#3B82F6", bg: "rgba(59,130,246,0.1)"  };
  return null;
}

export default function JudgePanel({ content, isStreaming }: Props) {
  const verdict = content ? extractVerdict(content) : null;

  return (
    <div className="max-w-3xl mx-auto">
      {/* Judge card */}
      <div
        className="rounded-2xl overflow-hidden border"
        style={{
          background: "linear-gradient(135deg, rgba(251,191,36,0.05), rgba(245,158,11,0.02))",
          borderColor: "rgba(251,191,36,0.12)",
        }}
      >
        {/* Streaming top bar */}
        {isStreaming && (
          <div
            className="h-0.5 w-full"
            style={{ background: "linear-gradient(90deg, transparent, #F59E0B, transparent)" }}
          />
        )}

        {/* Header */}
        <div className="px-6 py-4 border-b border-amber-500/10 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm"
            style={{ background: "linear-gradient(135deg, #F59E0B, #EF4444)", color: "white" }}>
            ⚖
          </div>
          <div className="flex-1">
            <div className="font-semibold text-white">Design Review Judge</div>
            <div className="text-xs text-amber-400/70">Final synthesis &amp; verdict</div>
          </div>

          {verdict && (
            <div
              className="px-3 py-1.5 rounded-lg text-xs font-bold tracking-wider border"
              style={{ color: verdict.color, background: verdict.bg, borderColor: verdict.color + "30" }}
            >
              {verdict.label}
            </div>
          )}

          {isStreaming && !verdict && (
            <div className="flex gap-1">
              {[0,150,300].map(d => (
                <div key={d} className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="px-6 py-5 overflow-y-auto max-h-[600px]">
          {content ? (
            <div className={`prose-standup ${isStreaming ? "typing-cursor" : ""}`}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          ) : (
            <div className="py-12 text-center text-amber-400/30 text-sm italic">
              Synthesizing all rounds...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
