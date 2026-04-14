interface Props {
  score: number;
  size?: "sm" | "md";
}

export default function SkepticismMeter({ score, size = "md" }: Props) {
  const pct = Math.round(score * 100);

  const { color, label, bg } =
    score < 0.3
      ? { color: "#10B981", label: "Approving", bg: "rgba(16,185,129,0.15)" }
      : score < 0.55
        ? { color: "#F59E0B", label: "Cautious", bg: "rgba(245,158,11,0.15)" }
        : score < 0.75
          ? { color: "#F97316", label: "Skeptical", bg: "rgba(249,115,22,0.15)" }
          : { color: "#EF4444", label: "Blocking", bg: "rgba(239,68,68,0.15)" };

  const h = size === "sm" ? "h-1" : "h-1.5";

  return (
    <div className="flex items-center gap-2">
      <div className={`flex-1 ${h} rounded-full overflow-hidden`} style={{ background: "rgba(255,255,255,0.06)" }}>
        <div
          className={`${h} rounded-full transition-all duration-700`}
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 8px ${color}60` }}
        />
      </div>
      <span
        className="text-[10px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap"
        style={{ color, background: bg }}
      >
        {label}
      </span>
    </div>
  );
}
