import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CompareData, CompareTimelinePoint, TimelinePoint } from "../types";
import { formatTopicLabel } from "./TopicBar";

interface SentimentTimelineProps {
  timeline: TimelinePoint[];
  compareMode?: boolean;
  compareData?: CompareData | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TimelinePoint & { xLabel: string; tooltipLabel: string } }>;
}

interface CompareTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: CompareTimelinePoint & { xLabel: string; tooltipLabel: string };
  }>;
  topicA: string;
  topicB: string;
}

function computeAdaptiveYAxis(values: number[]): { domain: [number, number]; ticks: number[] } {
  const valid = values.filter((v) => Number.isFinite(v));
  const maxAbs = valid.length > 0 ? Math.max(...valid.map((v) => Math.abs(v))) : 0.25;

  if (maxAbs <= 0.2) {
    return { domain: [-0.25, 0.25], ticks: [-0.25, 0, 0.25] };
  }
  if (maxAbs <= 0.42) {
    return { domain: [-0.5, 0.5], ticks: [-0.5, -0.25, 0, 0.25, 0.5] };
  }
  if (maxAbs <= 0.72) {
    return { domain: [-0.8, 0.8], ticks: [-0.8, -0.4, 0, 0.4, 0.8] };
  }
  return { domain: [-1, 1], ticks: [-1, -0.5, 0, 0.5, 1] };
}

/**
 * Produces strictly unique, readable X-axis and tooltip timestamps across 18–24 intervals.
 */
function buildUniqueAxisLabels<T extends { timestamp: string; label: string }>(
  points: T[]
): Array<T & { xLabel: string; tooltipLabel: string }> {
  if (points.length === 0) return [];

  const dates = points.map((p) => {
    const dt = new Date(p.timestamp);
    return Number.isNaN(dt.getTime()) ? null : dt;
  });

  const fmtTime = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const fmtTimeSec = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const fmtDayTime = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const fmtDayTimeSec = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const dayKeys = new Set(
    dates
      .filter((d): d is Date => d !== null)
      .map((d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)
  );
  const spansMultipleDays = dayKeys.size > 1;

  const baseCandidates = dates.map((d, idx) => {
    if (!d) return points[idx].label;
    return spansMultipleDays ? fmtDayTime.format(d) : fmtTime.format(d);
  });
  const hasMinuteDupes = new Set(baseCandidates).size < baseCandidates.length;

  const detailed = dates.map((d, idx) => {
    if (!d) return points[idx].label;
    if (spansMultipleDays) {
      return hasMinuteDupes ? fmtDayTimeSec.format(d) : fmtDayTime.format(d);
    }
    return hasMinuteDupes ? fmtTimeSec.format(d) : fmtTime.format(d);
  });

  // Final guard if two consecutive blocks fall in the exact same second
  const seenAxis = new Map<string, number>();
  return points.map((p, idx) => {
    const base = detailed[idx];
    const prevCount = seenAxis.get(base) ?? 0;
    seenAxis.set(base, prevCount + 1);
    const xLabel = prevCount === 0 ? base : `${base} #${prevCount + 1}`;
    const tooltipLabel = prevCount === 0 ? base : `${base} · Bloque ${prevCount + 1}`;
    return { ...p, xLabel, tooltipLabel };
  });
}

function ConsoleTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const scoreStr =
    pt.avg_score > 0 ? `+${pt.avg_score.toFixed(2)}` : pt.avg_score.toFixed(2);
  const tone =
    pt.avg_score >= 0.15
      ? "text-[#22C55E]"
      : pt.avg_score <= -0.15
      ? "text-[#EF4444]"
      : "text-[#F4F4F5]";

  return (
    <div className="rounded-[6px] border border-[#2E2E36] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5] shadow-[0_8px_20px_rgba(0,0,0,0.6)]">
      <div className="flex items-center justify-between gap-4 border-b border-[#1F1F24] pb-1 text-[10px] text-[#A1A1AA] tabular-nums">
        <span>{pt.tooltipLabel}</span>
        <span>N={pt.count}</span>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-4 tabular-nums">
        <span className="text-[10px] uppercase text-[#A1A1AA]">POLARIDAD</span>
        <span className={`text-sm font-semibold ${tone}`}>{scoreStr}</span>
      </div>
      <div className="mt-1 flex items-center gap-3 text-[10px] font-medium tabular-nums">
        <span className="text-[#22C55E]">+{pt.positive}</span>
        <span className="text-[#A1A1AA]">={pt.neutral}</span>
        <span className="text-[#EF4444]">-{pt.negative}</span>
      </div>
    </div>
  );
}

function CompareConsoleTooltip({
  active,
  payload,
  topicA,
  topicB,
}: CompareTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const fmt = (v: number | null) =>
    v === null ? "—" : v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2);

  return (
    <div className="rounded-[6px] border border-[#2E2E36] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5] shadow-[0_8px_20px_rgba(0,0,0,0.6)]">
      <div className="border-b border-[#1F1F24] pb-1 text-[10px] text-[#A1A1AA] tabular-nums">
        {pt.tooltipLabel}
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#FF5C1A]">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF5C1A]" />
            <span className="max-w-[130px] truncate">{topicA}</span>
          </span>
          <span className="font-semibold text-[#F4F4F5]">
            {fmt(pt.score_a)}{" "}
            <span className="text-[10px] font-normal text-[#A1A1AA]">(n={pt.count_a})</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#22C55E]">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
            <span className="max-w-[130px] truncate">{topicB}</span>
          </span>
          <span className="font-semibold text-[#22C55E]">
            {fmt(pt.score_b)}{" "}
            <span className="text-[10px] font-normal text-[#A1A1AA]">(n={pt.count_b})</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function SentimentTimeline({
  timeline,
  compareMode = false,
  compareData = null,
}: SentimentTimelineProps) {
  const singlePrepared = useMemo(() => buildUniqueAxisLabels(timeline), [timeline]);
  const singleYAxis = useMemo(
    () => computeAdaptiveYAxis(timeline.map((p) => p.avg_score)),
    [timeline]
  );

  const comparePrepared = useMemo(
    () => (compareData ? buildUniqueAxisLabels(compareData.timeline) : []),
    [compareData]
  );
  const compareYAxis = useMemo(() => {
    if (!compareData) return { domain: [-0.5, 0.5] as [number, number], ticks: [-0.5, 0, 0.5] };
    const vals: number[] = [];
    for (const p of compareData.timeline) {
      if (p.score_a !== null) vals.push(p.score_a);
      if (p.score_b !== null) vals.push(p.score_b);
    }
    return computeAdaptiveYAxis(vals);
  }, [compareData]);

  if (compareMode && compareData) {
    const topicA = formatTopicLabel(compareData.topic_a.topic);
    const topicB = formatTopicLabel(compareData.topic_b.topic);

    return (
      <section
        key="hw-timeline-compare"
        className="hw-module anim-hw-swap flex flex-col p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
              02 // OSCILOSCOPIO COMPARATIVO
            </span>
            <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Evolución del Sentimiento (CH-A vs CH-B)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-[#F4F4F5]">
              <span aria-hidden="true" className="inline-block h-[2px] w-4 bg-[#FF5C1A]" />
              <span className="max-w-[140px] truncate">{topicA}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
              <span
                aria-hidden="true"
                className="inline-block h-0 w-4 border-t-2 border-dashed border-[#22C55E]"
              />
              <span className="max-w-[140px] truncate">{topicB}</span>
            </span>
            <span className="rounded-[4px] border border-[#222227] bg-[#0B0B0D] px-2 py-0.5 text-[10px] text-[#A1A1AA] tabular-nums">
              {comparePrepared.length} PTS · REF 0.0
            </span>
          </div>
        </div>

        <div className="hw-well p-3">
          {comparePrepared.length === 0 ? (
            <div className="flex h-52 items-center justify-center font-mono text-xs text-[#71717A]">
              SIN DATOS SUFICIENTES PARA COMPARAR
            </div>
          ) : (
            <div
              role="img"
              aria-label={`Gráfico comparativo de evolución entre ${topicA} y ${topicB}`}
              className="h-52 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={comparePrepared}
                  margin={{ top: 10, right: 14, left: -14, bottom: 2 }}
                >
                  <CartesianGrid stroke="#1C1C21" strokeDasharray="2 3" vertical={false} />
                  <XAxis
                    dataKey="xLabel"
                    minTickGap={48}
                    interval="preserveStartEnd"
                    stroke="#222227"
                    tick={{
                      fill: "#A1A1AA",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickLine={false}
                    axisLine={{ stroke: "#1F1F24" }}
                    dy={5}
                  />
                  <YAxis
                    domain={compareYAxis.domain}
                    ticks={compareYAxis.ticks}
                    stroke="#222227"
                    tick={{
                      fill: "#A1A1AA",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ReferenceLine
                    y={0}
                    stroke="#52525B"
                    strokeWidth={1.25}
                    strokeDasharray="3 3"
                  />
                  <Tooltip
                    cursor={{ stroke: "#FF5C1A", strokeWidth: 1, strokeDasharray: "2 2" }}
                    content={<CompareConsoleTooltip topicA={topicA} topicB={topicB} />}
                  />
                  <Line
                    type="linear"
                    dataKey="score_a"
                    name={topicA}
                    stroke="#FF5C1A"
                    strokeWidth={2}
                    strokeLinejoin="miter"
                    connectNulls
                    isAnimationActive={false}
                    dot={false}
                    activeDot={{ r: 4, fill: "#FF5C1A", stroke: "#0B0B0D", strokeWidth: 1.5 }}
                  />
                  <Line
                    type="linear"
                    dataKey="score_b"
                    name={topicB}
                    stroke="#22C55E"
                    strokeWidth={2}
                    strokeLinejoin="miter"
                    strokeDasharray="5 3"
                    connectNulls
                    isAnimationActive={false}
                    dot={false}
                    activeDot={{ r: 4, fill: "#22C55E", stroke: "#0B0B0D", strokeWidth: 1.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      key="hw-timeline-single"
      className="hw-module anim-hw-swap flex flex-col p-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
            02 // SERIE TEMPORAL
          </span>
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            Evolución del Sentimiento
          </h2>
        </div>

        <span className="rounded-[4px] border border-[#222227] bg-[#0B0B0D] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA] tabular-nums">
          {singlePrepared.length} PTS · REF 0.0 · [{singleYAxis.domain[0]}, +{singleYAxis.domain[1]}]
        </span>
      </div>

      <div className="hw-well p-3">
        {singlePrepared.length === 0 ? (
          <div className="flex h-52 items-center justify-center font-mono text-xs text-[#71717A]">
            ESPERANDO MENCIONES PARA TRAZAR LA SEÑAL…
          </div>
        ) : (
          <div
            role="img"
            aria-label="Gráfico de evolución del sentimiento en el tiempo"
            className="h-52 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={singlePrepared}
                margin={{ top: 10, right: 14, left: -14, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="hwOrangeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF5C1A" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#FF5C1A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1C1C21" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="xLabel"
                  minTickGap={48}
                  interval="preserveStartEnd"
                  stroke="#222227"
                  tick={{
                    fill: "#A1A1AA",
                    fontSize: 10,
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                  tickLine={false}
                  axisLine={{ stroke: "#1F1F24" }}
                  dy={5}
                />
                <YAxis
                  domain={singleYAxis.domain}
                  ticks={singleYAxis.ticks}
                  stroke="#222227"
                  tick={{
                    fill: "#A1A1AA",
                    fontSize: 10,
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                  tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine
                  y={0}
                  stroke="#52525B"
                  strokeWidth={1.25}
                  strokeDasharray="3 3"
                />
                <Tooltip
                  cursor={{ stroke: "#FF5C1A", strokeWidth: 1, strokeDasharray: "2 2" }}
                  content={<ConsoleTooltip />}
                />
                <Area
                  type="linear"
                  dataKey="avg_score"
                  stroke="#FF5C1A"
                  strokeWidth={2}
                  strokeLinejoin="miter"
                  fill="url(#hwOrangeFill)"
                  isAnimationActive={false}
                  dot={false}
                  activeDot={{ r: 4, fill: "#FF5C1A", stroke: "#0B0B0D", strokeWidth: 1.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
