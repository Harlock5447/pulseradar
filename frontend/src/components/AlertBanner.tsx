import { AlertTriangle, Flame } from "lucide-react";
import type { AlertStatus } from "../types";

interface AlertBannerProps {
  alert: AlertStatus;
}

export function AlertBanner({ alert }: AlertBannerProps) {
  if (!alert.active) return null;

  const isCritical = alert.level === "critical";

  return (
    <div
      role="alert"
      className={`anim-hw-panel flex flex-col gap-2 rounded-[10px] border border-l-[3px] px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
        isCritical
          ? "border-[#3B1D1F] border-l-[#EF4444] bg-[#180E0F] text-[#F4F4F5]"
          : "border-[#3B2618] border-l-[#FF5C1A] bg-[#17110D] text-[#F4F4F5]"
      }`}
    >
      <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
        {isCritical ? (
          <Flame aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444] sm:mt-0" />
        ) : (
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5C1A] sm:mt-0"
          />
        )}

        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] ${
              isCritical
                ? "bg-[#EF4444] text-[#09090B]"
                : "bg-[#FF5C1A] text-[#09090B]"
            }`}
          >
            {isCritical ? "ALERTA CRÍTICA" : "ALERTA ACTIVA"}
          </span>
          <span className="font-semibold text-[#F4F4F5]">{alert.title}</span>
          <span className="text-[#A1A1AA]">{alert.message}</span>
        </div>
      </div>

      <span
        className={`shrink-0 self-end rounded-[5px] border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums sm:self-center ${
          isCritical
            ? "border-[#EF4444]/40 bg-[#0B0B0D] text-[#EF4444]"
            : "border-[#FF5C1A]/40 bg-[#0B0B0D] text-[#FF5C1A]"
        }`}
      >
        {(alert.negative_ratio * 100).toFixed(1)}% NEG · n={alert.window_size}
      </span>
    </div>
  );
}
