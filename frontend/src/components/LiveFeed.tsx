import { KeyboardEvent, useRef } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import type { Mention, SentimentFilter, SentimentLabel } from "../types";
import { formatTopicLabel } from "./TopicBar";

interface LiveFeedProps {
  mentions: Mention[];
  totalUnfiltered: number;
  sentimentFilter: SentimentFilter;
  selectedKeyword: string | null;
  feedSearch: string;
  recentIds: Set<string>;
  onSentimentFilterChange: (filter: SentimentFilter) => void;
  onSelectKeyword: (kw: string | null) => void;
  onFeedSearchChange: (value: string) => void;
  onSelectMention: (mention: Mention) => void;
}

const SENTIMENT_META: Record<
  SentimentLabel,
  { label: string; bar: string; badge: string; dot: string }
> = {
  positive: {
    label: "POS",
    bar: "bg-[#22C55E]",
    badge: "border-[#22C55E]/30 bg-[#0F1F15] text-[#22C55E]",
    dot: "bg-[#22C55E]",
  },
  neutral: {
    label: "NEU",
    bar: "bg-[#71717A]",
    badge: "border-[#2E2E36] bg-[#18181D] text-[#A1A1AA]",
    dot: "bg-[#71717A]",
  },
  negative: {
    label: "NEG",
    bar: "bg-[#EF4444]",
    badge: "border-[#EF4444]/30 bg-[#221113] text-[#EF4444]",
    dot: "bg-[#EF4444]",
  },
};

const TABS: { value: SentimentFilter; label: string; led: string }[] = [
  { value: "all", label: "Todos", led: "bg-[#FF5C1A]" },
  { value: "positive", label: "Positivo", led: "bg-[#22C55E]" },
  { value: "neutral", label: "Neutral", led: "bg-[#71717A]" },
  { value: "negative", label: "Negativo", led: "bg-[#EF4444]" },
];

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LiveFeed({
  mentions,
  totalUnfiltered,
  sentimentFilter,
  selectedKeyword,
  feedSearch,
  recentIds,
  onSentimentFilterChange,
  onSelectKeyword,
  onFeedSearchChange,
  onSelectMention,
}: LiveFeedProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    onSentimentFilterChange(TABS[nextIndex].value);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <section
      aria-label="Feed de Menciones en Vivo"
      className="hw-module flex h-full flex-col overflow-hidden"
    >
      {/* Header: Section Code + Physical Selector Tabs + Recessed Search */}
      <div className="space-y-3 border-b border-[#1F1F24] p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
              05 // FLUJO EN TIEMPO REAL
            </span>
            <div className="mt-0.5 flex items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                Feed de Menciones
              </h2>
              <span className="rounded-[5px] border border-[#24242A] bg-[#0B0B0D] px-2 py-0.5 font-mono text-[10px] font-medium text-[#A1A1AA] tabular-nums">
                {mentions.length}
                {mentions.length !== totalUnfiltered ? ` / ${totalUnfiltered}` : ""}
              </span>
            </div>
          </div>

          {/* Physical Selector Switch Tabs */}
          <div
            role="tablist"
            aria-label="Filtrar por sentimiento"
            className="hw-well inline-flex items-center gap-0.5 p-1"
          >
            {TABS.map((tab, idx) => {
              const active = sentimentFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`feed-tab-${tab.value}`}
                  aria-selected={active}
                  aria-controls="feed-tabpanel"
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => onSentimentFilterChange(tab.value)}
                  className={`focus-hw-base inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 font-mono text-[11px] font-medium transition-[background-color,color,border-color] duration-150 ${
                    active
                      ? "border border-[#2F2F37] bg-[#1A1A20] text-[#F4F4F5]"
                      : "border border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-1.5 w-1.5 rounded-[1px] ${
                      active ? tab.led : "bg-[#2C2C34]"
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recessed Dark Search + Active Keyword Chip */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor="feed-search-input" className="sr-only">
              Filtrar menciones por titular o fuente
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
            />
            <input
              id="feed-search-input"
              name="feedSearch"
              type="search"
              autoComplete="off"
              value={feedSearch}
              onChange={(e) => onFeedSearchChange(e.target.value)}
              placeholder="Filtrar por titular, medio o palabra clave…"
              className="focus-hw h-8 w-full rounded-[7px] border border-[#24242A] bg-[#0B0B0D] pl-8 pr-8 font-mono text-xs text-[#F4F4F5] placeholder-[#71717A] transition-[border-color] duration-150 focus:border-[#FF5C1A]"
            />
            {feedSearch && (
              <button
                type="button"
                onClick={() => onFeedSearchChange("")}
                aria-label="Limpiar búsqueda del feed"
                className="focus-hw absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] p-0.5 text-[#71717A] transition-colors hover:text-[#F4F4F5]"
              >
                <X aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {selectedKeyword && (
            <button
              type="button"
              onClick={() => onSelectKeyword(null)}
              aria-label={`Quitar filtro por #${selectedKeyword}`}
              className="btn-hw focus-hw inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border border-[#FF5C1A]/60 bg-[#FF5C1A]/15 px-2.5 font-mono text-[11px] font-semibold text-[#FF5C1A] hover:bg-[#FF5C1A]/25"
            >
              <span>#{selectedKeyword}</span>
              <X aria-hidden="true" className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Feed List */}
      <div
        id="feed-tabpanel"
        role="tabpanel"
        aria-labelledby={`feed-tab-${sentimentFilter}`}
        className="hw-scroll max-h-[510px] flex-1 overflow-y-auto px-4"
      >
        {mentions.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#F4F4F5]">
              SIN MENCIONES EN ESTE FILTRO
            </p>
            <p className="mt-1.5 text-xs text-[#71717A]">
              Prueba otra categoría, pulsa RSS o activa el interruptor de Modo Demo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1D1D22]">
            {mentions.map((item) => {
              const meta = SENTIMENT_META[item.sentiment];
              const isNew = recentIds.has(item.id);
              const scoreStr =
                item.score > 0 ? `+${item.score.toFixed(2)}` : item.score.toFixed(2);
              const isDemo =
                item.is_simulated || item.url.startsWith("https://pulseradar.demo/");

              return (
                <article
                  key={item.id}
                  onClick={() => onSelectMention(item)}
                  className={`feed-row-cv group relative cursor-pointer py-3.5 pl-3.5 transition-colors duration-150 ${
                    isNew
                      ? "anim-hw-mention -mx-4 bg-[#191310]/85 px-4 pl-[1.875rem] hover:bg-[#1E1713]"
                      : "-mx-4 px-4 pl-[1.875rem] hover:bg-[#16161B]"
                  }`}
                >
                  {/* 2px Vertical Left Sentiment Indicator Bar */}
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-3 left-4 top-3 w-[2px] rounded-full ${meta.bar}`}
                  />

                  {/* Top Monospace Metadata Line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-semibold tabular-nums ${meta.badge}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-1.5 w-1.5 rounded-[1px] ${meta.dot}`}
                        />
                        <span>{meta.label}</span>
                        <span>{scoreStr}</span>
                      </span>

                      <span className="max-w-[170px] truncate text-[#E4E4E7]">
                        {item.source}
                      </span>

                      <span className="max-w-[140px] truncate text-[#71717A]">
                        // {formatTopicLabel(item.topic)}
                      </span>

                      {isDemo && (
                        <span className="rounded-[3px] border border-[#FF5C1A]/35 bg-[#22140E] px-1 py-px text-[9px] font-semibold uppercase tracking-[0.06em] text-[#FF5C1A]">
                          DEMO
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#FF5C1A] opacity-0 transition-opacity duration-150 group-hover:opacity-100 sm:inline-flex sm:items-center sm:gap-1">
                        <span>INSPECCIONAR</span>
                        <ArrowRight aria-hidden="true" className="h-2.5 w-2.5" />
                      </span>
                      <time className="text-[#71717A] tabular-nums">
                        {formatDate(item.published_at)}
                      </time>
                    </div>
                  </div>

                  {/* Crisp Headline Button (Accessible Trigger for Inspector Drawer) */}
                  <h3 className="mt-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectMention(item);
                      }}
                      className="focus-hw block w-full rounded-[4px] text-left text-[14px] font-medium leading-snug text-[#F4F4F5] transition-colors duration-150 group-hover:text-[#FF5C1A]"
                    >
                      {item.title}
                    </button>
                  </h3>

                  {/* Subtle Dark Hashtag Pills */}
                  {item.keywords.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.keywords.slice(0, 4).map((kw) => {
                        const isSelected = selectedKeyword === kw;
                        return (
                          <button
                            key={`${item.id}-${kw}`}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectKeyword(isSelected ? null : kw);
                            }}
                            className={`btn-hw focus-hw rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                              isSelected
                                ? "border-[#FF5C1A] bg-[#FF5C1A] text-[#09090B]"
                                : "border-[#24242C] bg-[#0B0B0D] text-[#A1A1AA] hover:border-[#FF5C1A]/50 hover:text-[#F4F4F5]"
                            }`}
                          >
                            #{kw}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
