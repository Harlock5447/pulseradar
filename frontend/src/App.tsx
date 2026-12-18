import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AlertBanner } from "./components/AlertBanner";
import { BriefingPanel } from "./components/BriefingPanel";
import { Header } from "./components/Header";
import { KpiCards } from "./components/KpiCards";
import { LiveFeed } from "./components/LiveFeed";
import { LiveTicker } from "./components/LiveTicker";
import { MentionDrawer } from "./components/MentionDrawer";
import { SentimentDistribution } from "./components/SentimentDistribution";
import { SentimentTimeline } from "./components/SentimentTimeline";
import { TopicBar } from "./components/TopicBar";
import { TrendingKeywords } from "./components/TrendingKeywords";
import { API_BASE_URL } from "./config/env";
import { usePulseRadar } from "./hooks/usePulseRadar";
import type { Mention } from "./types";

export default function App() {
  const {
    topics,
    activeTopic,
    mentions,
    filteredMentions,
    analytics,
    simulation,
    briefing,
    briefingOpen,
    briefingLoading,
    compareMode,
    compareTopicA,
    compareTopicB,
    compareData,
    sentimentFilter,
    selectedKeyword,
    feedSearch,
    connectionStatus,
    loading,
    serverWaking,
    refreshing,
    togglingSim,
    toast,
    error,
    recentIds,
    setSentimentFilter,
    setSelectedKeyword,
    setFeedSearch,
    selectTopic,
    addTopic,
    removeTopic,
    toggleSimulation,
    refreshRss,
    generateBriefing,
    closeBriefing,
    toggleCompareMode,
    updateCompareTopics,
    showToast,
  } = usePulseRadar();

  const [selectedMention, setSelectedMention] = useState<Mention | null>(null);

  return (
    <div className="flex min-h-screen flex-col text-[#F4F4F5]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-[6px] focus:bg-[#FF5C1A] focus:px-3.5 focus:py-2 focus:font-mono focus:text-xs focus:font-semibold focus:text-[#09090B] focus:outline-none"
      >
        Saltar al contenido principal
      </a>

      {/* 32px Live Signal Ticker Strip */}
      <LiveTicker mentions={mentions} connectionStatus={connectionStatus} />

      {/* Compact Hardware Header */}
      <Header
        connectionStatus={connectionStatus}
        simulation={simulation}
        compareMode={compareMode}
        canCompare={topics.length >= 2}
        refreshing={refreshing}
        togglingSim={togglingSim}
        briefingLoading={briefingLoading}
        onAddTopic={addTopic}
        onToggleSimulation={toggleSimulation}
        onToggleCompareMode={toggleCompareMode}
        onRefreshRss={refreshRss}
        onGenerateBriefing={generateBriefing}
      />

      {/* Console Topic Rail / Compare Channel Selector */}
      <TopicBar
        topics={topics}
        activeTopic={activeTopic}
        compareMode={compareMode}
        compareTopicA={compareTopicA}
        compareTopicB={compareTopicB}
        onSelectTopic={selectTopic}
        onRemoveTopic={removeTopic}
        onUpdateCompareTopics={updateCompareTopics}
      />

      {/* Asymmetric Horizontal Bento Workspace */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 space-y-4 px-4 py-4 sm:px-6 lg:px-8"
      >
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-[10px] border border-[#EF4444]/40 border-l-[3px] border-l-[#EF4444] bg-[#180E0F] px-4 py-3 text-xs text-[#F4F4F5]"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>
              {error}. Verifica que el backend esté activo en{" "}
              <code
                translate="no"
                className="rounded-[4px] border border-[#2E2E36] bg-[#0B0B0D] px-1.5 py-0.5 font-mono text-[11px] text-[#FF5C1A]"
              >
                {API_BASE_URL}
              </code>
              .
            </span>
          </div>
        )}

        {!loading && !error && connectionStatus !== "connected" && (
          <div
            role="status"
            aria-live="polite"
            className="anim-hw-panel flex items-center justify-between gap-3 rounded-[8px] border border-[#27272E] border-l-2 border-l-[#FF5C1A] bg-[#121215] px-3.5 py-2 font-mono text-[11px] text-[#A1A1AA]"
          >
            <div className="flex items-center gap-2">
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-[#FF5C1A]" />
              <span className="text-[#F4F4F5]">Conectando con el servidor…</span>
              <span className="hidden text-[#71717A] sm:inline">
                Sincronizando stream en tiempo real
              </span>
            </div>
            <span className="text-[10px] uppercase tracking-[0.08em] text-[#FF5C1A]">
              {connectionStatus === "connecting" ? "SYNC" : "RECONECTANDO"}
            </span>
          </div>
        )}

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="hw-module flex h-64 flex-col items-center justify-center gap-2.5 px-6 text-center"
          >
            <div className="flex items-center gap-2.5 font-mono text-xs text-[#F4F4F5]">
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-[#FF5C1A]" />
              <span>Conectando con el servidor…</span>
            </div>
            {serverWaking ? (
              <p className="max-w-md font-mono text-[11px] leading-relaxed text-[#A1A1AA]">
                El servidor está despertando (cold start del plan gratuito). Esto puede tardar unos segundos la primera vez.
              </p>
            ) : (
              <p className="font-mono text-[10.5px] text-[#71717A]">
                Inicializando telemetría y canales en vivo de PulseRadar…
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Compact Hardware Alert Strip (when active in single-topic view) */}
            {!compareMode && <AlertBanner alert={analytics.alert} />}

            {/* Collapsible Executive Briefing Module */}
            <BriefingPanel
              briefing={briefing}
              open={briefingOpen}
              loading={briefingLoading}
              onClose={closeBriefing}
              onCopied={showToast}
            />

            {/* Primary Asymmetric Bento Row: Left 4 cols Telemetry Core + Right 8 cols Charts */}
            <section
              aria-label="Telemetría y evolución de sentimiento"
              className="grid grid-cols-1 gap-4 lg:grid-cols-12"
            >
              <div className="min-w-0 lg:col-span-4">
                <KpiCards
                  analytics={analytics}
                  activeTopic={activeTopic}
                  simulation={simulation}
                  compareMode={compareMode}
                  compareData={compareData}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
                <SentimentTimeline
                  timeline={analytics.timeline}
                  compareMode={compareMode}
                  compareData={compareData}
                />
                <SentimentDistribution
                  distribution={analytics.distribution}
                  compareMode={compareMode}
                  compareData={compareData}
                />
              </div>
            </section>

            {/* Bottom Asymmetric Bento Row: Left 5 cols VU-Meter Trends + Right 7 cols Live Feed */}
            <section
              aria-label="Tendencias y flujo de menciones"
              className="grid grid-cols-1 gap-4 lg:grid-cols-12"
            >
              <div className="min-w-0 lg:col-span-5">
                <TrendingKeywords
                  keywords={analytics.trending_keywords}
                  selectedKeyword={selectedKeyword}
                  onSelectKeyword={setSelectedKeyword}
                />
              </div>

              <div className="min-w-0 lg:col-span-7">
                <LiveFeed
                  mentions={filteredMentions}
                  totalUnfiltered={mentions.length}
                  sentimentFilter={sentimentFilter}
                  selectedKeyword={selectedKeyword}
                  feedSearch={feedSearch}
                  recentIds={recentIds}
                  onSentimentFilterChange={setSentimentFilter}
                  onSelectKeyword={setSelectedKeyword}
                  onFeedSearchChange={setFeedSearch}
                  onSelectMention={setSelectedMention}
                />
              </div>
            </section>
          </>
        )}
      </main>

      {/* Minimal Hardware Footer */}
      <footer className="mt-2 border-t border-[#1F1F24] bg-[#0C0C0F] py-3">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 font-mono text-[11px] text-[#71717A] sm:px-6 lg:px-8">
          <span>
            <span translate="no" className="font-semibold text-[#A1A1AA]">
              PULSERADAR
            </span>{" "}
            // OBSIDIAN TELEMETRY ENGINE
          </span>
          <span translate="no">FASTAPI · WEBSOCKETS · REACT · RECHARTS</span>
        </div>
      </footer>

      {/* Obsidian Hardware Publication Inspector Drawer */}
      <MentionDrawer
        mention={selectedMention}
        onClose={() => setSelectedMention(null)}
        onSelectKeyword={(kw) => setSelectedKeyword(kw)}
        onNotify={showToast}
      />

      {/* Accessible Live Region Obsidian Toast */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed bottom-5 right-5 z-50"
      >
        {toast && (
          <div className="anim-hw-toast pointer-events-auto flex items-center gap-2 rounded-[8px] border border-[#2C2C34] border-l-[3px] border-l-[#FF5C1A] bg-[#121215] px-4 py-2.5 font-mono text-xs text-[#F4F4F5] shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[#22C55E]" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}
