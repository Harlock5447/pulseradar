import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, FileText, Loader2, X } from "lucide-react";
import type { BriefingData, SentimentLabel } from "../types";
import { formatTopicLabel } from "./TopicBar";

interface BriefingPanelProps {
  briefing: BriefingData | null;
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onCopied?: (msg: string) => void;
}

const SENTIMENT_BADGE: Record<SentimentLabel, { label: string; cls: string; dot: string }> = {
  positive: {
    label: "POS",
    cls: "border-[#22C55E]/35 bg-[#0F1F15] text-[#22C55E]",
    dot: "bg-[#22C55E]",
  },
  neutral: {
    label: "NEU",
    cls: "border-[#2E2E36] bg-[#17171C] text-[#A1A1AA]",
    dot: "bg-[#71717A]",
  },
  negative: {
    label: "NEG",
    cls: "border-[#EF4444]/35 bg-[#221113] text-[#EF4444]",
    dot: "bg-[#EF4444]",
  },
};

function formatBriefingTime(iso: string): string {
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

export function BriefingPanel({
  briefing,
  open,
  loading,
  onClose,
  onCopied,
}: BriefingPanelProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!briefing) return;
    const impactLine = briefing.top_impact_mention
      ? `\nMención de mayor impacto (${briefing.top_impact_mention.score > 0 ? "+" : ""}${briefing.top_impact_mention.score.toFixed(2)}): ${briefing.top_impact_mention.title} — ${briefing.top_impact_mention.source} (${briefing.top_impact_mention.url})`
      : "";
    const text = [
      `BRIEFING EJECUTIVO · ${briefing.topic.toUpperCase()}`,
      briefing.headline,
      "",
      briefing.summary,
      "",
      "Factores clave:",
      ...briefing.key_drivers.map((d) => `- ${d}`),
      impactLine,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopied?.("Briefing copiado al portapapeles.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      onCopied?.("No se pudo acceder al portapapeles.");
    }
  };

  const impact = briefing?.top_impact_mention ?? null;
  const impactMeta = impact ? SENTIMENT_BADGE[impact.sentiment] : null;
  const impactScore =
    impact && impact.score > 0
      ? `+${impact.score.toFixed(2)}`
      : impact
      ? impact.score.toFixed(2)
      : "";

  return (
    <section
      aria-label="Briefing Ejecutivo"
      className="hw-module anim-hw-panel overflow-hidden border-l-[3px] border-l-[#FF5C1A]"
    >
      {/* Hardware Console Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F24] bg-[#0D0D10] px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#FF5C1A] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#09090B]">
            <FileText aria-hidden="true" className="h-3 w-3" />
            BRIEFING //
          </span>
          {briefing && (
            <>
              <span className="font-sans text-xs font-semibold text-[#F4F4F5]">
                {formatTopicLabel(briefing.topic)}
              </span>
              <span aria-hidden="true" className="text-[#3F3F46]">
                ·
              </span>
              <span className="text-[#A1A1AA] tabular-nums">
                {formatBriefingTime(briefing.generated_at)}
              </span>
              <span className="rounded-[5px] border border-[#27272E] bg-[#121215] px-2 py-0.5 text-[10px] text-[#A1A1AA] tabular-nums">
                {briefing.engine === "llm" ? "ENGINE:LLM" : "ENGINE:LOCAL"} · n=
                {briefing.sample_size}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!briefing || loading}
            className="btn-hw focus-hw inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[#27272E] bg-[#17171C] px-2.5 font-mono text-[11px] font-medium text-[#F4F4F5] hover:border-[#3F3F46] hover:bg-[#1E1E24] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copied ? (
              <>
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#22C55E]" />
                <span className="text-[#22C55E]">Copiado</span>
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#A1A1AA]" />
                <span>Copiar resumen</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar briefing ejecutivo"
            className="btn-hw focus-hw inline-flex h-7 items-center gap-1 rounded-[6px] border border-[#27272E] bg-[#121215] px-2.5 font-mono text-[11px] font-medium text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5]"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2.5 px-5 py-8 font-mono text-xs text-[#A1A1AA]"
        >
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-[#FF5C1A]" />
          <span>SINTETIZANDO ÚLTIMAS MENCIONES…</span>
        </div>
      ) : briefing ? (
        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
          {/* Left 8 cols: Executive Narrative & Drivers */}
          <div className="min-w-0 lg:col-span-8">
            <h2 className="[text-wrap:balance] text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[#F4F4F5]">
              {briefing.headline}
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#A1A1AA]">
              {briefing.summary}
            </p>

            {briefing.key_drivers.length > 0 && (
              <ul className="mt-3.5 space-y-1.5 border-t border-[#1F1F24] pt-3">
                {briefing.key_drivers.map((driver, idx) => (
                  <li
                    key={`${idx}-${driver.slice(0, 18)}`}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-[#E4E4E7]"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-[6px] inline-block h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#FF5C1A]"
                    />
                    <span className="min-w-0 break-words">{driver}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right 4 cols: Top Impact Mention Well */}
          <div className="min-w-0 lg:col-span-4">
            <div className="hw-well flex h-full flex-col justify-between p-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                    MAYOR IMPACTO
                  </span>
                  {impact && impactMeta && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${impactMeta.cls}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block h-1.5 w-1.5 rounded-[1px] ${impactMeta.dot}`}
                      />
                      <span>{impactMeta.label}</span>
                      <span>{impactScore}</span>
                    </span>
                  )}
                </div>

                {impact ? (
                  <>
                    <a
                      href={impact.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-hw-base group mt-2.5 block rounded-[4px] text-[13.5px] font-medium leading-snug text-[#F4F4F5] transition-colors duration-150 hover:text-[#FF5C1A]"
                    >
                      <span>{impact.title}</span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="ml-1 inline-block h-3.5 w-3.5 align-text-top text-[#71717A] transition-[transform,color] duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-[#FF5C1A]"
                      />
                    </a>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#1D1D22] pt-2.5 font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                      <span className="min-w-0 truncate text-[#E4E4E7]">
                        {impact.source}
                      </span>
                      <span className="shrink-0 text-[#71717A]">
                        {formatBriefingTime(impact.published_at)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 font-mono text-[11px] text-[#71717A]">
                    Sin menciones destacadas en esta ventana.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
