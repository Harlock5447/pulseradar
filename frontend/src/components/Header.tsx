import { FormEvent, useState } from "react";
import { ArrowLeftRight, FileText, Loader2, Plus, RefreshCw, Search } from "lucide-react";
import type { ConnectionStatus, SimulationStatus } from "../types";

interface HeaderProps {
  connectionStatus: ConnectionStatus;
  simulation: SimulationStatus;
  compareMode: boolean;
  canCompare: boolean;
  refreshing: boolean;
  togglingSim: boolean;
  briefingLoading: boolean;
  onAddTopic: (name: string) => Promise<void>;
  onToggleSimulation: () => Promise<void>;
  onToggleCompareMode: () => Promise<void>;
  onRefreshRss: () => Promise<void>;
  onGenerateBriefing: () => Promise<void>;
}

export function Header({
  connectionStatus,
  simulation,
  compareMode,
  canCompare,
  refreshing,
  togglingSim,
  briefingLoading,
  onAddTopic,
  onToggleSimulation,
  onToggleCompareMode,
  onRefreshRss,
  onGenerateBriefing,
}: HeaderProps) {
  const [topicInput, setTopicInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = topicInput.trim();
    if (!cleaned || submitting) return;
    setSubmitting(true);
    try {
      await onAddTopic(cleaned);
      setTopicInput("");
    } finally {
      setSubmitting(false);
    }
  };

  const wsMeta =
    connectionStatus === "connected"
      ? { dot: "bg-[#22C55E]", text: "WS·OK", aria: "WebSocket conectado" }
      : connectionStatus === "connecting"
      ? { dot: "bg-[#FF5C1A]", text: "WS·SYNC", aria: "WebSocket conectando" }
      : { dot: "bg-[#EF4444]", text: "WS·OFF", aria: "WebSocket desconectado" };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1F1F24] bg-[#0F0F12]">
      <div className="mx-auto max-w-[1440px] px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Geometric Hardware Brand */}
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#2C2C34] bg-[#16161B]"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="8" cy="8" r="6" stroke="#52525B" strokeWidth="1.25" />
                <path d="M8 2V5M8 11V14M2 8H5M11 8H14" stroke="#A1A1AA" strokeWidth="1.25" />
                <circle cx="8" cy="8" r="2.2" fill="#FF5C1A" />
              </svg>
            </div>

            <div className="flex items-center gap-2.5">
              <h1
                translate="no"
                className="font-sans text-[18px] font-bold leading-none tracking-[-0.03em] text-[#F4F4F5]"
              >
                PulseRadar
              </h1>

              <span
                role="status"
                aria-live="polite"
                aria-label={wsMeta.aria}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#222227] bg-[#0B0B0D] px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-[#A1A1AA]"
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-1.5 w-1.5 rounded-full ${wsMeta.dot}`}
                />
                {wsMeta.text}
              </span>
            </div>
          </div>

          {/* Center: Dark Raycast-style Command Input */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-1 items-center rounded-[8px] border border-[#1D1D22] bg-[#0B0B0D] p-1 transition-[border-color,box-shadow] duration-150 focus-within:border-[#FF5C1A] focus-within:ring-2 focus-within:ring-[#FF5C1A]/20 lg:mx-4 lg:max-w-sm"
          >
            <label htmlFor="hw-topic-input" className="sr-only">
              Monitorear tema nuevo
            </label>
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
              />
              <input
                id="hw-topic-input"
                name="topic"
                type="text"
                autoComplete="off"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Monitorear tema (ej. Robótica)…"
                className="h-7 w-full bg-transparent pl-8 pr-2 font-mono text-xs text-[#F4F4F5] placeholder-[#71717A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              aria-label="Agregar tema al monitoreo"
              title="Agregar tema"
              className="btn-hw focus-hw inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border border-[#2A2A32] bg-[#18181D] text-[#F4F4F5] hover:border-[#FF5C1A] hover:text-[#FF5C1A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-[#FF5C1A]" />
              ) : (
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          </form>

          {/* Right: Tactile Hardware Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* RSS Refresh */}
            <button
              type="button"
              onClick={onRefreshRss}
              disabled={refreshing}
              aria-busy={refreshing}
              title="Consultar Google News RSS ahora"
              className="btn-hw focus-hw inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#26262E] bg-[#16161B] px-2.5 font-mono text-[11px] font-medium text-[#F4F4F5] hover:border-[#3A3A44] hover:bg-[#1C1C22] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 text-[#A1A1AA] ${refreshing ? "animate-spin text-[#FF5C1A]" : ""}`}
              />
              <span>{refreshing ? "SYNC…" : "RSS"}</span>
            </button>

            {/* Physical Hardware Toggle Switch for Modo Demo */}
            <button
              type="button"
              role="switch"
              aria-checked={simulation.enabled}
              aria-busy={togglingSim}
              onClick={onToggleSimulation}
              disabled={togglingSim}
              className={`btn-hw focus-hw inline-flex h-8 items-center gap-2 rounded-[6px] border px-2.5 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
                simulation.enabled
                  ? "border-[#FF5C1A]/60 bg-[#1B1310] text-[#F4F4F5]"
                  : "border-[#26262E] bg-[#16161B] text-[#A1A1AA] hover:border-[#3A3A44] hover:text-[#F4F4F5]"
              }`}
            >
              {/* Status LED */}
              <span
                aria-hidden="true"
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  simulation.enabled ? "bg-[#FF5C1A]" : "bg-[#3F3F46]"
                }`}
              />
              <span>{simulation.enabled ? "DEMO 2S" : "DEMO"}</span>
              {/* Machined Physical Switch Housing */}
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-[3px] border p-[2px] transition-colors duration-150 ${
                  simulation.enabled
                    ? "border-[#FF5C1A] bg-[#FF5C1A]/25"
                    : "border-[#2E2E36] bg-[#0B0B0D]"
                }`}
              >
                <span
                  className={`flex h-full w-3.5 items-center justify-center rounded-[2px] transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    simulation.enabled
                      ? "translate-x-[12px] bg-[#FF5C1A]"
                      : "translate-x-0 bg-[#52525B]"
                  }`}
                />
              </span>
            </button>

            {/* Compare Toggle */}
            <button
              type="button"
              onClick={onToggleCompareMode}
              disabled={!canCompare && !compareMode}
              aria-pressed={compareMode}
              className={`btn-hw focus-hw inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${
                compareMode
                  ? "border-[#FF5C1A] bg-[#1D1410] text-[#FF5C1A]"
                  : "border-[#26262E] bg-[#16161B] text-[#F4F4F5] hover:border-[#3A3A44] hover:bg-[#1C1C22]"
              }`}
            >
              <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{compareMode ? "A×B ON" : "Comparar"}</span>
            </button>

            {/* Primary Signal Orange CTA: Generar Briefing */}
            <button
              type="button"
              onClick={onGenerateBriefing}
              disabled={briefingLoading}
              aria-busy={briefingLoading}
              className="btn-hw focus-hw inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#FF5C1A] px-3 text-xs font-semibold text-[#09090B] hover:bg-[#FF7038] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {briefingLoading ? (
                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              <span>{briefingLoading ? "Generando…" : "Generar Briefing"}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
