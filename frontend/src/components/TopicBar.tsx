import { X } from "lucide-react";
import type { TopicItem } from "../types";

interface TopicBarProps {
  topics: TopicItem[];
  activeTopic: string;
  compareMode: boolean;
  compareTopicA: string;
  compareTopicB: string;
  onSelectTopic: (topic: string) => void;
  onRemoveTopic: (name: string) => Promise<void>;
  onUpdateCompareTopics: (topicA: string, topicB: string) => Promise<void>;
}

export function formatTopicLabel(name: string): string {
  if (!name) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function TopicBar({
  topics,
  activeTopic,
  compareMode,
  compareTopicA,
  compareTopicB,
  onSelectTopic,
  onRemoveTopic,
  onUpdateCompareTopics,
}: TopicBarProps) {
  const totalCount = topics.reduce((sum, t) => sum + t.mention_count, 0);

  return (
    <nav
      aria-label="Consola de temas monitoreados"
      className="border-b border-[#1F1F24] bg-[#0C0C0F]"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-2.5 sm:px-6 lg:px-8">
        {compareMode ? (
          <div
            key="hw-compare-rail"
            className="anim-hw-swap flex flex-wrap items-center gap-2.5"
          >
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FF5C1A]">
              MODO COMPARATIVO //
            </span>

            <label className="inline-flex items-center gap-2 rounded-[6px] border border-[#FF5C1A]/55 bg-[#121215] px-2.5 py-1 transition-[border-color] duration-150 focus-within:border-[#FF5C1A] focus-within:ring-2 focus-within:ring-[#FF5C1A]/25">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#FF5C1A]"
              />
              <span className="font-mono text-[10px] uppercase text-[#A1A1AA]">
                CH-A
              </span>
              <select
                name="compareTopicA"
                aria-label="Seleccionar Tema A"
                value={compareTopicA}
                onChange={(e) => onUpdateCompareTopics(e.target.value, compareTopicB)}
                className="max-w-[175px] truncate bg-[#121215] text-xs font-medium text-[#F4F4F5] focus:outline-none"
              >
                {topics.map((t) => (
                  <option key={`a-${t.id}`} value={t.name} className="bg-[#121215] text-[#F4F4F5]">
                    {formatTopicLabel(t.name)}
                  </option>
                ))}
              </select>
            </label>

            <span className="font-mono text-[11px] font-semibold text-[#71717A]">
              VS
            </span>

            <label className="inline-flex items-center gap-2 rounded-[6px] border border-[#22C55E]/50 bg-[#121215] px-2.5 py-1 transition-[border-color] duration-150 focus-within:border-[#22C55E] focus-within:ring-2 focus-within:ring-[#22C55E]/25">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#22C55E]"
              />
              <span className="font-mono text-[10px] uppercase text-[#A1A1AA]">
                CH-B
              </span>
              <select
                name="compareTopicB"
                aria-label="Seleccionar Tema B"
                value={compareTopicB}
                onChange={(e) => onUpdateCompareTopics(compareTopicA, e.target.value)}
                className="max-w-[175px] truncate bg-[#121215] text-xs font-medium text-[#F4F4F5] focus:outline-none"
              >
                {topics.map((t) => (
                  <option key={`b-${t.id}`} value={t.name} className="bg-[#121215] text-[#F4F4F5]">
                    {formatTopicLabel(t.name)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div
            key="hw-topic-rail"
            className="anim-hw-swap flex flex-wrap items-center gap-2"
          >
            <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
              CANALES //
            </span>

            <button
              type="button"
              aria-pressed={activeTopic === "all"}
              onClick={() => onSelectTopic("all")}
              className={`btn-hw focus-hw-base inline-flex items-center gap-2 rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                activeTopic === "all"
                  ? "border-[#FF5C1A] bg-[#181412] text-[#F4F4F5]"
                  : "border-[#222227] bg-[#121215] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  activeTopic === "all" ? "bg-[#FF5C1A]" : "bg-[#3F3F46]"
                }`}
              />
              <span>Todos</span>
              <span className="font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                {totalCount}
              </span>
            </button>

            {topics.map((t) => {
              const isActive = activeTopic === t.name;
              const label = formatTopicLabel(t.name);
              return (
                <div
                  key={t.id}
                  className={`group inline-flex max-w-[235px] items-center rounded-[6px] border text-xs font-medium transition-[background-color,border-color,color] duration-150 ${
                    isActive
                      ? "border-[#FF5C1A] bg-[#181412] text-[#F4F4F5]"
                      : "border-[#222227] bg-[#121215] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onSelectTopic(t.name)}
                    className="btn-hw focus-hw-base inline-flex min-w-0 items-center gap-2 rounded-l-[5px] px-2.5 py-1"
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        isActive ? "bg-[#FF5C1A]" : "bg-[#3F3F46]"
                      }`}
                    />
                    <span className="truncate">{label}</span>
                    <span
                      className={`shrink-0 font-mono text-[10px] tabular-nums ${
                        isActive ? "text-[#FF5C1A]" : "text-[#71717A]"
                      }`}
                    >
                      {t.mention_count}
                    </span>
                  </button>

                  {topics.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveTopic(t.name)}
                      aria-label={`Eliminar tema ${label}`}
                      title={`Eliminar ${label}`}
                      className="focus-hw-base mr-1 shrink-0 rounded-[4px] p-1 text-[#71717A] transition-colors duration-150 hover:bg-[#222227] hover:text-[#EF4444]"
                    >
                      <X aria-hidden="true" className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}
