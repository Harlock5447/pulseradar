import { useState } from "react";
import { Pause, Play } from "lucide-react";
import type { ConnectionStatus, Mention, SentimentLabel } from "../types";

interface LiveTickerProps {
  mentions: Mention[];
  connectionStatus: ConnectionStatus;
}

const DOT_COLOR: Record<SentimentLabel, string> = {
  positive: "bg-[#22C55E]",
  neutral: "bg-[#71717A]",
  negative: "bg-[#EF4444]",
};

const SCORE_COLOR: Record<SentimentLabel, string> = {
  positive: "text-[#22C55E]",
  neutral: "text-[#A1A1AA]",
  negative: "text-[#EF4444]",
};

export function LiveTicker({ mentions, connectionStatus }: LiveTickerProps) {
  const [paused, setPaused] = useState(false);

  const items = mentions.slice(0, 12);
  const tickerList = items.length > 0 ? [...items, ...items] : [];

  const ledColor =
    connectionStatus === "connected"
      ? "bg-[#FF5C1A]"
      : connectionStatus === "connecting"
      ? "bg-[#A1A1AA]"
      : "bg-[#EF4444]";

  return (
    <div
      aria-label="Cinta de señal en vivo"
      className="flex h-8 w-full items-center border-b border-[#1F1F24] bg-[#0D0D10] font-mono text-[11px] text-[#A1A1AA]"
    >
      {/* Left Fixed Hardware Signal Tag */}
      <div className="flex h-full shrink-0 items-center gap-2 border-r border-[#1F1F24] bg-[#121215] px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F4F4F5]">
        <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-[1px] ${ledColor}`} />
        <span>LIVE SIGNAL</span>
      </div>

      {/* Continuous Marquee Viewport (pauses on hover, focus-within, or manual pause) */}
      <div className="hw-ticker-viewport relative flex min-w-0 flex-1 items-center overflow-hidden">
        {tickerList.length === 0 ? (
          <div className="truncate px-4 text-[11px] text-[#71717A]">
            ESPERANDO SEÑAL DE MENCIONES VÍA WEBSOCKET…
          </div>
        ) : (
          <div
            className="hw-ticker-track items-center"
            style={paused ? { animationPlayState: "paused" } : undefined}
          >
            {tickerList.map((item, idx) => {
              const scoreStr =
                item.score > 0 ? `+${item.score.toFixed(2)}` : item.score.toFixed(2);
              return (
                <a
                  key={`${item.id}-${idx}`}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={idx >= items.length ? -1 : 0}
                  aria-hidden={idx >= items.length ? true : undefined}
                  className="focus-hw-base inline-flex items-center gap-2 border-r border-[#1F1F24] px-4 py-1 transition-colors hover:bg-[#16161B] hover:text-[#F4F4F5]"
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_COLOR[item.sentiment]}`}
                  />
                  <span className="shrink-0 font-semibold text-[#A1A1AA]">
                    {item.source}
                  </span>
                  <span className="max-w-[290px] truncate text-[#F4F4F5]">
                    {item.title}
                  </span>
                  <span className={`shrink-0 font-semibold tabular-nums ${SCORE_COLOR[item.sentiment]}`}>
                    {scoreStr}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>

      {/* Pause / Resume Control for Accessibility */}
      {items.length > 0 && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          aria-label={paused ? "Reanudar cinta en vivo" : "Pausar cinta en vivo"}
          title={paused ? "Reanudar cinta" : "Pausar cinta"}
          className="focus-hw-base flex h-full w-8 shrink-0 items-center justify-center border-l border-[#1F1F24] bg-[#121215] text-[#A1A1AA] transition-colors hover:bg-[#1B1B20] hover:text-[#F4F4F5]"
        >
          {paused ? (
            <Play aria-hidden="true" className="h-3 w-3 fill-current text-[#FF5C1A]" />
          ) : (
            <Pause aria-hidden="true" className="h-3 w-3" />
          )}
        </button>
      )}
    </div>
  );
}
