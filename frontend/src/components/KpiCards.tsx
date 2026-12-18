import type { AnalyticsData, CompareData, SimulationStatus } from "../types";
import { SentimentGauge } from "./SentimentGauge";
import { formatTopicLabel } from "./TopicBar";

interface KpiCardsProps {
  analytics: AnalyticsData;
  activeTopic: string;
  simulation: SimulationStatus;
  compareMode?: boolean;
  compareData?: CompareData | null;
}

const MATRIX_SLOTS = 24;

function computeMatrixCounts(posPct: number, neuPct: number, negPct: number) {
  const totalPct = posPct + neuPct + negPct;
  if (totalPct <= 0) {
    return { pos: 0, neu: 0, neg: 0 };
  }
  const pos = Math.round((posPct / 100) * MATRIX_SLOTS);
  const neg = Math.round((negPct / 100) * MATRIX_SLOTS);
  const neu = Math.max(0, MATRIX_SLOTS - pos - neg);
  return { pos, neu, neg };
}

function formatSigned(val: number): string {
  return val > 0 ? `+${val.toFixed(2)}` : val.toFixed(2);
}

export function KpiCards({
  analytics,
  activeTopic,
  simulation,
  compareMode = false,
  compareData = null,
}: KpiCardsProps) {
  // Compare Mode: 4-col Hardware Comparison Core
  if (compareMode && compareData) {
    const { topic_a: a, topic_b: b, leader, score_delta } = compareData;
    const labelA = formatTopicLabel(a.topic);
    const labelB = formatTopicLabel(b.topic);
    const leaderLabel =
      leader === "Empate" || leader === "Sin datos" ? leader : formatTopicLabel(leader);

    const matA = computeMatrixCounts(
      a.distribution.positive_pct,
      a.distribution.neutral_pct,
      a.distribution.negative_pct
    );
    const matB = computeMatrixCounts(
      b.distribution.positive_pct,
      b.distribution.neutral_pct,
      b.distribution.negative_pct
    );

    return (
      <section
        key="telemetry-compare"
        aria-label="Núcleo comparativo de telemetría"
        className="hw-module anim-hw-swap flex h-full flex-col justify-between gap-4 p-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FF5C1A]">
              01 // COMPARATIVA A×B
            </span>
            <h2 className="mt-0.5 truncate text-base font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              {labelA} vs {labelB}
            </h2>
          </div>
          <span className="shrink-0 rounded-[4px] border border-[#FF5C1A]/50 bg-[#1F1410] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FF5C1A]">
            LÍDER
          </span>
        </div>

        {/* Semicircular Delta Gauge */}
        <SentimentGauge
          score={score_delta}
          label={
            leader === "Empate"
              ? "EMPATE"
              : `LÍDER: ${leaderLabel.slice(0, 14).toUpperCase()}`
          }
        />

        {/* Head-to-Head Mentions & Polarity Well */}
        <div className="hw-well grid grid-cols-2 divide-x divide-[#1D1D22]">
          <div className="min-w-0 p-3">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#A1A1AA]">
              <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF5C1A]" />
              <span className="truncate">{labelA}</span>
            </div>
            <div className="mt-1.5 font-sans text-2xl font-bold tracking-[-0.03em] text-[#F4F4F5] tabular-nums">
              {a.total_mentions.toLocaleString("es-ES")}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#FF5C1A] tabular-nums">
              SCORE {formatSigned(a.avg_score)}
            </div>
          </div>

          <div className="min-w-0 p-3">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#A1A1AA]">
              <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              <span className="truncate">{labelB}</span>
            </div>
            <div className="mt-1.5 font-sans text-2xl font-bold tracking-[-0.03em] text-[#F4F4F5] tabular-nums">
              {b.total_mentions.toLocaleString("es-ES")}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#22C55E] tabular-nums">
              SCORE {formatSigned(b.avg_score)}
            </div>
          </div>
        </div>

        {/* Dual Matrix Bars */}
        <div className="space-y-2.5">
          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span className="text-[#FF5C1A]">CH-A POS/NEG</span>
              <span className="text-[#A1A1AA]">
                <span className="text-[#22C55E]">{a.distribution.positive_pct.toFixed(0)}%</span> /{" "}
                <span className="text-[#EF4444]">{a.distribution.negative_pct.toFixed(0)}%</span>
              </span>
            </div>
            <div className="grid grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
              {Array.from({ length: MATRIX_SLOTS }, (_, i) => {
                const bg =
                  i < matA.pos
                    ? "bg-[#22C55E]"
                    : i < matA.pos + matA.neu
                    ? "bg-[#52525B]"
                    : "bg-[#EF4444]";
                return <span key={i} className={`h-2 rounded-[1px] ${bg}`} />;
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span className="text-[#22C55E]">CH-B POS/NEG</span>
              <span className="text-[#A1A1AA]">
                <span className="text-[#22C55E]">{b.distribution.positive_pct.toFixed(0)}%</span> /{" "}
                <span className="text-[#EF4444]">{b.distribution.negative_pct.toFixed(0)}%</span>
              </span>
            </div>
            <div className="grid gap-[2px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
              {Array.from({ length: MATRIX_SLOTS }, (_, i) => {
                const bg =
                  i < matB.pos
                    ? "bg-[#22C55E]"
                    : i < matB.pos + matB.neu
                    ? "bg-[#52525B]"
                    : "bg-[#EF4444]";
                return <span key={i} className={`h-2 rounded-[1px] ${bg}`} />;
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Standard Single-Topic Telemetry Core (4-col Left Bento Module)
  const { total_mentions, avg_score, distribution, alert } = analytics;
  const activeLabel =
    activeTopic === "all" ? "Todos los temas" : formatTopicLabel(activeTopic);

  const matrix = computeMatrixCounts(
    distribution.positive_pct,
    distribution.neutral_pct,
    distribution.negative_pct
  );

  const alertMeta =
    alert.level === "critical"
      ? {
          label: "ALERTA CRÍTICA",
          cls: "border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]",
          dot: "bg-[#EF4444]",
        }
      : alert.level === "warning"
      ? {
          label: "ATENCIÓN",
          cls: "border-[#FF5C1A]/60 bg-[#FF5C1A]/15 text-[#FF5C1A]",
          dot: "bg-[#FF5C1A]",
        }
      : {
          label: "ESTABLE",
          cls: "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]",
          dot: "bg-[#22C55E]",
        };

  return (
    <section
      key="telemetry-single"
      aria-label="Núcleo de telemetría"
      className="hw-module anim-hw-swap flex h-full flex-col justify-between gap-4 p-4"
    >
      {/* Top Module Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
            01 // NÚCLEO DE TELEMETRÍA
          </span>
          <h2 className="mt-0.5 truncate text-base font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            {activeLabel}
          </h2>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] ${alertMeta.cls}`}
        >
          <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${alertMeta.dot}`} />
          {alertMeta.label}
        </span>
      </div>

      {/* Custom Semicircular SVG Radar Gauge */}
      <SentimentGauge score={avg_score} />

      {/* Heroic Total Mentions Well */}
      <div className="hw-well flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
            MENCIONES ANALIZADAS
          </span>
          <div className="mt-1 font-sans text-3xl font-bold leading-none tracking-[-0.03em] text-[#F4F4F5] tabular-nums">
            {total_mentions.toLocaleString("es-ES")}
          </div>
        </div>

        <div className="text-right font-mono text-[10px] tabular-nums">
          <span
            className={`inline-block rounded-[4px] border px-2 py-0.5 font-semibold ${
              simulation.enabled
                ? "border-[#FF5C1A]/50 bg-[#FF5C1A]/15 text-[#FF5C1A]"
                : "border-[#2A2A32] bg-[#16161B] text-[#A1A1AA]"
            }`}
          >
            {simulation.enabled ? "DEMO 2S" : "FEED LIVE"}
          </span>
          <div className="mt-1.5 text-[#A1A1AA]">
            NEG {(alert.negative_ratio * 100).toFixed(1)}% / &gt;
            {Math.round(alert.threshold * 100)}%
          </div>
        </div>
      </div>

      {/* Matrix-Style Segmented Balance Bar (24 discrete micro-blocks) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-[#22C55E]">
            {distribution.positive_pct.toFixed(0)}% POS
          </span>
          <span className="text-[#A1A1AA]">
            {distribution.neutral_pct.toFixed(0)}% NEU
          </span>
          <span className="text-[#EF4444]">
            {distribution.negative_pct.toFixed(0)}% NEG
          </span>
        </div>

        <div
          role="img"
          aria-label={`Balance de sentimiento: ${distribution.positive_pct.toFixed(0)}% positivo, ${distribution.neutral_pct.toFixed(0)}% neutral, ${distribution.negative_pct.toFixed(0)}% negativo`}
          className="grid gap-[3px] rounded-[6px] border border-[#1D1D22] bg-[#0B0B0D] p-1.5"
          style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
        >
          {Array.from({ length: MATRIX_SLOTS }, (_, i) => {
            const color =
              total_mentions === 0
                ? "bg-[#1D1D22]"
                : i < matrix.pos
                ? "bg-[#22C55E]"
                : i < matrix.pos + matrix.neu
                ? "bg-[#52525B]"
                : "bg-[#EF4444]";
            return <span key={i} className={`h-2.5 rounded-[1px] transition-colors duration-200 ${color}`} />;
          })}
        </div>
      </div>
    </section>
  );
}
