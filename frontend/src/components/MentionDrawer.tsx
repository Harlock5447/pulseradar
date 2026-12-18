import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Info, Radio, Sparkles, X } from "lucide-react";
import type { Mention } from "../types";
import { resolvePolarityTier } from "./SentimentGauge";
import { formatTopicLabel } from "./TopicBar";

interface MentionDrawerProps {
  mention: Mention | null;
  onClose: () => void;
  onSelectKeyword: (keyword: string) => void;
  onNotify?: (message: string) => void;
}

function formatExactDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function MentionDrawer({
  mention,
  onClose,
  onSelectKeyword,
  onNotify,
}: MentionDrawerProps) {
  const [copied, setCopied] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mention) return;
    setCopied(false);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mention, onClose]);

  if (!mention) return null;

  const clampedScore = Math.max(-1, Math.min(1, mention.score));
  const tier = resolvePolarityTier(clampedScore);
  const scoreStr =
    clampedScore > 0 ? `+${clampedScore.toFixed(2)}` : clampedScore.toFixed(2);
  const markerPct = ((clampedScore + 1) / 2) * 100;
  const fillLeftPct = clampedScore >= 0 ? 50 : markerPct;
  const fillWidthPct = Math.abs(markerPct - 50);

  const isDemo =
    mention.is_simulated || mention.url.startsWith("https://pulseradar.demo/");

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(mention.url);
      setCopied(true);
      onNotify?.("Enlace copiado al portapapeles.");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify?.("No se pudo copiar el enlace al portapapeles.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="presentation"
    >
      {/* Backdrop — click outside to close */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="anim-hw-backdrop fixed inset-0 bg-[#09090B]/75"
      />

      {/* Obsidian Hardware Slide-Over Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="mention-drawer-title"
        className="anim-hw-drawer relative z-10 flex h-full w-full max-w-[520px] flex-col border-l border-[#27272E] bg-[#121215] text-[#F4F4F5] shadow-[-16px_0_48px_rgba(0,0,0,0.75)]"
        style={{ boxShadow: "inset 1px 0 0 rgba(255,255,255,0.04), -16px 0 48px rgba(0,0,0,0.75)" }}
      >
        {/* Top System Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1F1F24] bg-[#0D0D10] px-5 py-3">
          <div className="flex min-w-0 items-center gap-2 font-mono text-[10px]">
            <span className="font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
              INSPECTOR // PUBLICACIÓN
            </span>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border px-2 py-0.5 font-semibold uppercase tracking-[0.08em] ${
                isDemo
                  ? "border-[#FF5C1A]/45 bg-[#24140E] text-[#FF5C1A]"
                  : "border-[#22C55E]/35 bg-[#0F1F15] text-[#22C55E]"
              }`}
            >
              {isDemo ? (
                <Sparkles aria-hidden="true" className="h-2.5 w-2.5" />
              ) : (
                <Radio aria-hidden="true" className="h-2.5 w-2.5" />
              )}
              <span>{isDemo ? "SIMULACIÓN DEMO" : "FUENTE RSS EN VIVO"}</span>
            </span>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar inspector de publicación"
            className="btn-hw focus-hw inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#27272E] bg-[#16161B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5]"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="hw-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Metadata Header */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-semibold text-[#F4F4F5]">
                  {mention.source}
                </span>
                <span className="shrink-0 text-[#FF5C1A]">
                  // {formatTopicLabel(mention.topic)}
                </span>
              </div>
              <time className="shrink-0 text-[10.5px] text-[#A1A1AA] tabular-nums">
                {formatExactDateTime(mention.published_at)}
              </time>
            </div>

            <h2
              id="mention-drawer-title"
              className="[text-wrap:balance] text-[19px] font-semibold leading-snug tracking-[-0.02em] text-[#F4F4F5]"
            >
              {mention.title}
            </h2>
          </div>

          {/* Editorial Preview / Summary Well */}
          <section aria-label="Resumen de la publicación" className="hw-well p-4">
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
              <span>EXTRACTO EDITORIAL</span>
              <span>{isDemo ? "FEED SIMULADO" : "VISTA PREVIA RSS"}</span>
            </div>
            <p className="text-[13.5px] leading-relaxed text-[#D4D4D8]">
              {mention.summary ||
                `Publicación monitoreada en ${mention.source} bajo el canal ${formatTopicLabel(mention.topic)}.`}
            </p>
          </section>

          {/* Sentiment Telemetry Analysis Block */}
          <section
            aria-label="Análisis de sentimiento"
            className="hw-well space-y-4 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                ANÁLISIS NLP // POLARIDAD
              </span>
              <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                ESCALA [-1.0 .. +1.0]
              </span>
            </div>

            {/* Large Verdict Badge + Numeric Score */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-2 rounded-[6px] border px-3 py-1.5 font-mono text-xs font-semibold tracking-[0.08em] ${tier.badgeClass}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-[1px] ${tier.dotClass}`}
                />
                <span>{tier.label}</span>
              </span>

              <div className="text-right font-mono tabular-nums">
                <span className="text-2xl font-semibold leading-none tracking-[-0.03em] text-[#F4F4F5]">
                  {scoreStr}
                </span>
                <span className="ml-1.5 text-[10px] uppercase text-[#71717A]">
                  SCORE
                </span>
              </div>
            </div>

            {/* Precision Mini Polarity Bar [-1.0 .. 0.0 .. +1.0] */}
            <div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-[3px] border border-[#24242C] bg-[#141418]">
                {/* Active Polarity Fill from Center 0.0 */}
                <div
                  aria-hidden="true"
                  className="absolute bottom-0 top-0 transition-[left,width] duration-200"
                  style={{
                    left: `${fillLeftPct}%`,
                    width: `${Math.max(fillWidthPct, 1.5)}%`,
                    backgroundColor: tier.arcColor,
                    opacity: 0.85,
                  }}
                />
                {/* Center 0.0 Tick */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-1/2 top-0 w-[1.5px] -translate-x-1/2 bg-[#71717A]"
                />
                {/* Indicator Needle Notch */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 top-0 w-[3px] -translate-x-1/2 bg-[#F4F4F5]"
                  style={{ left: `${markerPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#71717A] tabular-nums">
                <span>-1.0 NEG</span>
                <span>0.0 REF</span>
                <span>+1.0 POS</span>
              </div>
            </div>

            {/* Matched Sentiment Terms (Explainability) */}
            <div className="border-t border-[#1D1D22] pt-3">
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                TÉRMINOS QUE INFLUYERON EN EL PUNTAJE
              </span>
              {mention.matched_terms && mention.matched_terms.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {mention.matched_terms.map((mt, idx) => {
                    const isPos = mt.polarity === "positive";
                    const wStr =
                      mt.weight > 0 ? `+${mt.weight.toFixed(2)}` : mt.weight.toFixed(2);
                    return (
                      <span
                        key={`${mt.term}-${idx}`}
                        className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                          isPos
                            ? "border-[#22C55E]/35 bg-[#0F1F15] text-[#22C55E]"
                            : "border-[#EF4444]/35 bg-[#221113] text-[#EF4444]"
                        }`}
                      >
                        <span className="font-medium text-[#F4F4F5]">{mt.term}</span>
                        <span className="text-[10px] font-semibold">{wStr}</span>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1.5 font-mono text-[11px] text-[#71717A]">
                  Sin términos léxicos de alta carga emocional detectados (tono informativo).
                </p>
              )}
            </div>

            {/* Extracted Keywords */}
            {mention.keywords.length > 0 && (
              <div className="border-t border-[#1D1D22] pt-3">
                <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                  PALABRAS CLAVE DETECTADAS (CLIC PARA FILTRAR)
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {mention.keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        onSelectKeyword(kw);
                        onClose();
                      }}
                      className="btn-hw focus-hw-base rounded-[5px] border border-[#27272E] bg-[#141419] px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA] hover:border-[#FF5C1A]/60 hover:text-[#F4F4F5]"
                    >
                      #{kw}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Demo Notice Banner (when simulated) */}
          {isDemo && (
            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#FF5C1A]/35 bg-[#1B130F] px-3.5 py-3 text-xs text-[#E4E4E7]">
              <Info
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5C1A]"
              />
              <div>
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#FF5C1A]">
                  PUBLICACIÓN DE DEMOSTRACIÓN
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[#A1A1AA]">
                  Esta mención fue generada por el Modo Demo para simular el flujo en tiempo real y no apunta a un artículo web externo.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1F24] bg-[#0D0D10] px-5 py-3.5">
          {isDemo ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-[7px] border border-[#27272E] bg-[#18181D] px-3.5 font-mono text-xs font-semibold text-[#71717A] opacity-70"
            >
              <span>Sin enlace externo real</span>
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          ) : (
            <a
              href={mention.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-hw focus-hw inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-[#FF5C1A] px-3.5 font-mono text-xs font-semibold text-[#09090B] hover:bg-[#FF7038]"
            >
              <span>Abrir publicación original</span>
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="btn-hw focus-hw inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[#27272E] bg-[#16161B] px-3 font-mono text-xs font-medium text-[#F4F4F5] hover:border-[#3F3F46] hover:bg-[#1E1E24]"
            >
              {copied ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#22C55E]" />
                  <span className="text-[#22C55E]">Copiado</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#A1A1AA]" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="btn-hw focus-hw inline-flex h-9 items-center gap-1 rounded-[7px] border border-[#27272E] bg-[#121215] px-3 font-mono text-xs font-medium text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5]"
            >
              <span>Cerrar</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
