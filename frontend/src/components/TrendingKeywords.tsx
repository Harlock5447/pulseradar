import { X } from "lucide-react";
import type { KeywordTrend } from "../types";

interface TrendingKeywordsProps {
  keywords: KeywordTrend[];
  selectedKeyword: string | null;
  onSelectKeyword: (keyword: string | null) => void;
}

const VU_SEGMENTS = 14;

function polarityTone(score: number): {
  led: string;
  badge: string;
} {
  if (score >= 0.15) {
    return {
      led: "#22C55E",
      badge: "border-[#22C55E]/30 bg-[#0F1F15] text-[#22C55E]",
    };
  }
  if (score <= -0.15) {
    return {
      led: "#EF4444",
      badge: "border-[#EF4444]/30 bg-[#221113] text-[#EF4444]",
    };
  }
  return {
    led: "#FF5C1A",
    badge: "border-[#2A2A32] bg-[#18181D] text-[#A1A1AA]",
  };
}

export function TrendingKeywords({
  keywords,
  selectedKeyword,
  onSelectKeyword,
}: TrendingKeywordsProps) {
  const maxCount = keywords.length > 0 ? Math.max(...keywords.map((k) => k.count), 1) : 1;

  return (
    <section
      aria-label="Top 10 Trending Topics"
      className="hw-module flex h-full flex-col p-4"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            04 // TÉRMINOS FRECUENTES
          </span>
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            Top 10 Trending Topics
          </h2>
        </div>

        {selectedKeyword ? (
          <button
            type="button"
            onClick={() => onSelectKeyword(null)}
            aria-label={`Quitar filtro por #${selectedKeyword}`}
            className="btn-hw focus-hw inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#FF5C1A]/60 bg-[#FF5C1A]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FF5C1A] hover:bg-[#FF5C1A]/25"
          >
            <span>#{selectedKeyword}</span>
            <X aria-hidden="true" className="h-3 w-3" />
          </button>
        ) : (
          <span className="shrink-0 font-mono text-[10px] text-[#71717A]">
            CLIC P/FILTRAR
          </span>
        )}
      </div>

      <div className="hw-well flex-1 p-2">
        {keywords.length === 0 ? (
          <div className="flex h-56 items-center justify-center font-mono text-[11px] text-[#71717A]">
            SIN PALABRAS CLAVE DETECTADAS
          </div>
        ) : (
          <ul className="divide-y divide-[#1A1A20]">
            {keywords.map((item, idx) => {
              const isSelected = selectedKeyword === item.keyword;
              const litCount = Math.max(
                1,
                Math.min(VU_SEGMENTS, Math.round((item.count / maxCount) * VU_SEGMENTS))
              );
              const scoreStr =
                item.avg_score > 0
                  ? `+${item.avg_score.toFixed(2)}`
                  : item.avg_score.toFixed(2);
              const tone = polarityTone(item.avg_score);
              const activeLedColor = isSelected ? "#FF5C1A" : tone.led;

              return (
                <li key={item.keyword}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectKeyword(isSelected ? null : item.keyword)}
                    className={`focus-hw-base group block w-full rounded-[5px] px-2 py-2 text-left transition-[background-color,color] duration-150 ${
                      isSelected ? "bg-[#1A1513]" : "hover:bg-[#141418]"
                    }`}
                  >
                    {/* Top Row: Index + Keyword + Polarity Badge + Count */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`w-5 shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
                            isSelected ? "text-[#FF5C1A]" : "text-[#71717A]"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`truncate text-[13px] font-medium transition-colors duration-150 ${
                            isSelected
                              ? "text-[#FF5C1A]"
                              : "text-[#F4F4F5] group-hover:text-[#FF5C1A]"
                          }`}
                        >
                          {item.keyword}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                        <span
                          className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${tone.badge}`}
                        >
                          {scoreStr}
                        </span>
                        <span className="min-w-[26px] text-right text-xs font-semibold text-[#F4F4F5]">
                          {item.count}
                        </span>
                      </div>
                    </div>

                    {/* VU-Meter / Segmented LED Intensity Bar */}
                    <div
                      aria-hidden="true"
                      className="mt-1.5 ml-7 grid grid-cols-14 gap-[3px]"
                      style={{
                        gridTemplateColumns: `repeat(${VU_SEGMENTS}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: VU_SEGMENTS }).map((_, segIdx) => {
                        const isLit = segIdx < litCount;
                        return (
                          <span
                            key={segIdx}
                            className="h-[5px] rounded-[1px] transition-colors duration-150"
                            style={{
                              backgroundColor: isLit ? activeLedColor : "#1B1B20",
                              opacity: isLit ? (isSelected ? 1 : 0.88) : 1,
                            }}
                          />
                        );
                      })}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
