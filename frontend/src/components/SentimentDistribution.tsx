import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CompareData, SentimentDistribution as DistType } from "../types";
import { formatTopicLabel } from "./TopicBar";

interface SentimentDistributionProps {
  distribution: DistType;
  compareMode?: boolean;
  compareData?: CompareData | null;
}

interface DistItem {
  name: string;
  count: number;
  pct: number;
  color: string;
  textClass: string;
}

interface GroupedDistItem {
  name: string;
  pctA: number;
  pctB: number;
  countA: number;
  countB: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DistItem }>;
}

interface GroupedTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: GroupedDistItem }>;
  topicA: string;
  topicB: string;
}

function DistTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-[6px] border border-[#2E2E36] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5]">
      <div className="text-[10px] uppercase text-[#A1A1AA]">{item.name}</div>
      <div className="mt-0.5 font-semibold tabular-nums">
        {item.count} ({item.pct.toFixed(1)}%)
      </div>
    </div>
  );
}

function GroupedTooltip({ active, payload, topicA, topicB }: GroupedTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-[6px] border border-[#2E2E36] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5]">
      <div className="border-b border-[#1F1F24] pb-1 text-[10px] uppercase text-[#A1A1AA]">
        {row.name}
      </div>
      <div className="mt-1.5 space-y-1 text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="max-w-[130px] truncate text-[#FF5C1A]">{topicA}</span>
          <span className="font-semibold">
            {row.pctA.toFixed(1)}% ({row.countA})
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="max-w-[130px] truncate text-[#22C55E]">{topicB}</span>
          <span className="font-semibold text-[#22C55E]">
            {row.pctB.toFixed(1)}% ({row.countB})
          </span>
        </div>
      </div>
    </div>
  );
}

export function SentimentDistribution({
  distribution,
  compareMode = false,
  compareData = null,
}: SentimentDistributionProps) {
  if (compareMode && compareData) {
    const a = compareData.topic_a;
    const b = compareData.topic_b;
    const labelA = formatTopicLabel(a.topic);
    const labelB = formatTopicLabel(b.topic);

    const grouped: GroupedDistItem[] = [
      {
        name: "POS",
        pctA: a.distribution.positive_pct,
        pctB: b.distribution.positive_pct,
        countA: a.distribution.positive,
        countB: b.distribution.positive,
      },
      {
        name: "NEU",
        pctA: a.distribution.neutral_pct,
        pctB: b.distribution.neutral_pct,
        countA: a.distribution.neutral,
        countB: b.distribution.neutral,
      },
      {
        name: "NEG",
        pctA: a.distribution.negative_pct,
        pctB: b.distribution.negative_pct,
        countA: a.distribution.negative,
        countB: b.distribution.negative,
      },
    ];

    return (
      <section
        key="hw-dist-compare"
        className="hw-module anim-hw-swap p-4"
      >
        <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
              03 // DISTRIBUCIÓN (%)
            </span>
            <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Balance Comparado
            </h2>

            <div className="mt-3 space-y-2 font-mono text-[11px] tabular-nums">
              <div className="hw-well flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="flex min-w-0 items-center gap-1.5 text-[#F4F4F5]">
                  <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 bg-[#FF5C1A]" />
                  <span className="truncate">{labelA}</span>
                </span>
                <span className="shrink-0 text-[#A1A1AA]">N={a.total_mentions}</span>
              </div>
              <div className="hw-well flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="flex min-w-0 items-center gap-1.5 text-[#F4F4F5]">
                  <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 bg-[#22C55E]" />
                  <span className="truncate">{labelB}</span>
                </span>
                <span className="shrink-0 text-[#A1A1AA]">N={b.total_mentions}</span>
              </div>
            </div>
          </div>

          <div className="hw-well p-2.5 md:col-span-8">
            <div
              role="img"
              aria-label={`Distribución comparada entre ${labelA} y ${labelB}`}
              className="h-32 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={grouped}
                  barGap={4}
                  barCategoryGap="24%"
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1C1C21" strokeDasharray="2 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#222227"
                    tick={{
                      fill: "#A1A1AA",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    stroke="#222227"
                    tick={{
                      fill: "#71717A",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.03)" }}
                    content={<GroupedTooltip topicA={labelA} topicB={labelB} />}
                  />
                  <Bar
                    dataKey="pctA"
                    name={labelA}
                    fill="#FF5C1A"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="pctB"
                    name={labelB}
                    fill="#22C55E"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const data: DistItem[] = [
    {
      name: "Positivo",
      count: distribution.positive,
      pct: distribution.positive_pct,
      color: "#22C55E",
      textClass: "text-[#22C55E]",
    },
    {
      name: "Neutral",
      count: distribution.neutral,
      pct: distribution.neutral_pct,
      color: "#71717A",
      textClass: "text-[#A1A1AA]",
    },
    {
      name: "Negativo",
      count: distribution.negative,
      pct: distribution.negative_pct,
      color: "#EF4444",
      textClass: "text-[#EF4444]",
    },
  ];

  const total = distribution.positive + distribution.neutral + distribution.negative;

  return (
    <section
      key="hw-dist-single"
      className="hw-module anim-hw-swap p-4"
    >
      <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
        {/* Left: Title + Compact Monospace Readout Cards */}
        <div className="md:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
                03 // DISTRIBUCIÓN
              </span>
              <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                Distribución de Sentimientos
              </h2>
            </div>
            <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
              N={total}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {data.map((row) => (
              <div key={row.name} className="hw-well min-w-0 px-2.5 py-2">
                <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase text-[#A1A1AA]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate">{row.name.slice(0, 3)}</span>
                </div>
                <div className={`mt-1 font-mono text-sm font-semibold tabular-nums ${row.textClass}`}>
                  {row.pct.toFixed(1)}%
                </div>
                <div className="font-mono text-[10px] text-[#71717A] tabular-nums">
                  {row.count}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Precision Hardware Bar Plot */}
        <div className="hw-well p-2.5 md:col-span-7">
          {total === 0 ? (
            <div className="flex h-32 items-center justify-center font-mono text-xs text-[#71717A]">
              SIN MENCIONES CLASIFICADAS
            </div>
          ) : (
            <div
              role="img"
              aria-label={`Distribución: ${distribution.positive} positivas, ${distribution.neutral} neutrales, ${distribution.negative} negativas`}
              className="h-32 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data}
                  barCategoryGap="28%"
                  margin={{ top: 18, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1C1C21" strokeDasharray="2 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#222227"
                    tick={{
                      fill: "#A1A1AA",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="#222227"
                    tick={{
                      fill: "#71717A",
                      fontSize: 10,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.03)" }}
                    content={<DistTooltip />}
                  />
                  <Bar
                    dataKey="count"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={42}
                    isAnimationActive={false}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="top"
                      style={{
                        fill: "#F4F4F5",
                        fontSize: 10,
                        fontFamily: "'JetBrains Mono', monospace",
                        fontWeight: 600,
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
