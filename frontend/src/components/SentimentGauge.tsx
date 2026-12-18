interface SentimentGaugeProps {
  score: number;
  label?: string;
}

export interface PolarityTier {
  label: string;
  arcColor: string;
  hubColor: string;
  needleColor: string;
  badgeClass: string;
  dotClass: string;
}

export function resolvePolarityTier(score: number): PolarityTier {
  if (score <= -0.35) {
    return {
      label: "CRÍTICO",
      arcColor: "#EF4444",
      hubColor: "#EF4444",
      needleColor: "#EF4444",
      badgeClass: "border-[#EF4444]/55 bg-[#2A1012] text-[#EF4444]",
      dotClass: "bg-[#EF4444]",
    };
  }
  if (score <= -0.08) {
    return {
      label: "NEGATIVO",
      arcColor: "#F87171",
      hubColor: "#F87171",
      needleColor: "#F87171",
      badgeClass: "border-[#F87171]/45 bg-[#231315] text-[#F87171]",
      dotClass: "bg-[#F87171]",
    };
  }
  if (score < 0.08) {
    return {
      label: "ESTABLE",
      arcColor: "#FF5C1A",
      hubColor: "#FF5C1A",
      needleColor: "#FF5C1A",
      badgeClass: "border-[#34343D] bg-[#17171C] text-[#A1A1AA]",
      dotClass: "bg-[#A1A1AA]",
    };
  }
  if (score < 0.35) {
    return {
      label: "POSITIVO",
      arcColor: "#22C55E",
      hubColor: "#22C55E",
      needleColor: "#22C55E",
      badgeClass: "border-[#22C55E]/45 bg-[#0E2116] text-[#22C55E]",
      dotClass: "bg-[#22C55E]",
    };
  }
  return {
    label: "MUY POSITIVO",
    arcColor: "#4ADE80",
    hubColor: "#4ADE80",
    needleColor: "#4ADE80",
    badgeClass: "border-[#4ADE80]/55 bg-[#0D2818] text-[#4ADE80]",
    dotClass: "bg-[#4ADE80]",
  };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, startAngleDeg);
  const end = polarToCartesian(cx, cy, r, endAngleDeg);
  const sweepFlag = endAngleDeg < startAngleDeg ? 1 : 0;
  const largeArc = Math.abs(endAngleDeg - startAngleDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function SentimentGauge({ score, label }: SentimentGaugeProps) {
  const clamped = Math.max(-1, Math.min(1, score));
  // Needle rotation relative to straight-up (0 deg = score 0.0, -90 deg = -1.0, +90 deg = +1.0)
  const needleDeg = clamped * 90;
  const tier = resolvePolarityTier(clamped);

  const cx = 130;
  const cy = 122;
  const trackR = 78;

  // Math angles for polarToCartesian (180 = left, 90 = top, 0 = right)
  const scoreMathAngle = 90 - clamped * 90;
  const hasArc = Math.abs(clamped) >= 0.015;

  const activeArcPath = hasArc
    ? clamped > 0
      ? describeArc(cx, cy, trackR, 90, scoreMathAngle)
      : describeArc(cx, cy, trackR, scoreMathAngle, 90)
    : "";

  const scoreStr = clamped > 0 ? `+${clamped.toFixed(2)}` : clamped.toFixed(2);
  const toneLabel = label || tier.label;

  const ticks = Array.from({ length: 21 }, (_, idx) => {
    const val = -1 + idx * 0.1;
    const mathAngle = 90 - val * 90;
    const isMajor = idx % 5 === 0;
    const innerR = isMajor ? 88 : 92;
    const outerR = 98;
    const p1 = polarToCartesian(cx, cy, innerR, mathAngle);
    const p2 = polarToCartesian(cx, cy, outerR, mathAngle);
    return { idx, val, isMajor, p1, p2 };
  });

  return (
    <div className="hw-well relative flex flex-col items-center px-3 pt-3 pb-3.5">
      <div className="flex w-full items-center justify-between px-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
        <span>RADAR // POLARIDAD</span>
        <span className="text-[#71717A] tabular-nums">[-1.0 .. +1.0]</span>
      </div>

      <svg
        viewBox="0 0 260 144"
        role="img"
        aria-label={`Medidor de polaridad en ${scoreStr}, estado ${toneLabel}`}
        className="mt-1 h-[138px] w-full max-w-[260px] overflow-visible"
      >
        {/* Graduated Hardware Tick Marks */}
        {ticks.map((t) => (
          <line
            key={t.idx}
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            stroke={t.val === 0 ? "#FF5C1A" : t.isMajor ? "#71717A" : "#2A2A32"}
            strokeWidth={t.isMajor ? 1.5 : 1}
          />
        ))}

        {/* Major Scale Labels */}
        <text
          x="16"
          y="134"
          fill="#71717A"
          fontSize="9"
          fontFamily="'JetBrains Mono', monospace"
        >
          -1.0
        </text>
        <text
          x="130"
          y="14"
          textAnchor="middle"
          fill="#A1A1AA"
          fontSize="9"
          fontFamily="'JetBrains Mono', monospace"
        >
          0.0
        </text>
        <text
          x="244"
          y="134"
          textAnchor="end"
          fill="#71717A"
          fontSize="9"
          fontFamily="'JetBrains Mono', monospace"
        >
          +1.0
        </text>

        {/* Semicircular Recessed Track */}
        <path
          d={describeArc(cx, cy, trackR, 180, 0)}
          fill="none"
          stroke="#1D1D22"
          strokeWidth="8"
          strokeLinecap="butt"
        />

        {/* Subtle Inner Concentric Ring */}
        <path
          d={describeArc(cx, cy, 56, 180, 0)}
          fill="none"
          stroke="#1A1A20"
          strokeWidth="1"
          strokeDasharray="2 4"
        />

        {/* Active Polarity Sweep Arc */}
        {hasArc && (
          <path
            d={activeArcPath}
            fill="none"
            stroke={tier.arcColor}
            strokeWidth="8"
            strokeLinecap="butt"
            className="hw-svg-color"
          />
        )}

        {/* Precision Mechanical Needle */}
        <g
          className="hw-needle"
          style={{
            transform: `rotate(${needleDeg.toFixed(1)}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
          }}
        >
          <polygon
            points={`${cx - 2.5},${cy} ${cx},${cy - 72} ${cx + 2.5},${cy}`}
            fill={tier.needleColor}
            className="hw-svg-color"
          />
          <circle
            cx={cx}
            cy={cy - 70}
            r="2"
            fill={tier.hubColor}
            className="hw-svg-color"
          />
        </g>

        {/* Machined Center Pivot Hub */}
        <circle cx={cx} cy={cy} r="8" fill="#18181D" stroke="#2E2E36" strokeWidth="1.5" />
        <circle
          cx={cx}
          cy={cy}
          r="3.2"
          fill={tier.hubColor}
          className="hw-svg-color"
        />
      </svg>

      {/* Heroic Digital Score Readout + Reactive Status Badge */}
      <div className="-mt-1 flex items-center gap-2.5">
        <span className="font-mono text-3xl font-semibold leading-none tracking-[-0.03em] text-[#F4F4F5] tabular-nums">
          {scoreStr}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] transition-[background-color,border-color,color] duration-200 ${tier.badgeClass}`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 rounded-[1px] transition-colors duration-200 ${tier.dotClass}`}
          />
          <span>{toneLabel}</span>
        </span>
      </div>
    </div>
  );
}
