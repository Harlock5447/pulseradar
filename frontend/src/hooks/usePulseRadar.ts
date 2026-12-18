import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "../config/env";
import { api, getWebSocketUrl } from "../services/api";
import type {
  AnalyticsData,
  BriefingData,
  CompareData,
  ConnectionStatus,
  Mention,
  SentimentFilter,
  SimulationStatus,
  TopicItem,
  WSMessage,
} from "../types";

const EMPTY_ANALYTICS: AnalyticsData = {
  topic: null,
  total_mentions: 0,
  avg_score: 0,
  distribution: {
    positive: 0,
    neutral: 0,
    negative: 0,
    positive_pct: 0,
    neutral_pct: 0,
    negative_pct: 0,
  },
  timeline: [],
  trending_keywords: [],
  alert: {
    level: "normal",
    active: false,
    title: "Esperando datos",
    message: "Conecta una fuente RSS o activa el Modo Demo para ver métricas en vivo.",
    negative_ratio: 0,
    window_size: 0,
    spike_detected: false,
    threshold: 0.6,
  },
  updated_at: new Date().toISOString(),
};

export function usePulseRadar() {
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [activeTopic, setActiveTopic] = useState<string>("Inteligencia Artificial");
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData>(EMPTY_ANALYTICS);
  const [simulation, setSimulation] = useState<SimulationStatus>({
    enabled: false,
    topic: "Inteligencia Artificial",
    interval_seconds: 2,
    injected_count: 0,
  });

  // Executive Briefing state
  const [briefing, setBriefing] = useState<BriefingData | null>(null);
  const [briefingOpen, setBriefingOpen] = useState<boolean>(false);
  const [briefingLoading, setBriefingLoading] = useState<boolean>(false);

  // Compare Mode state (Topic A vs Topic B)
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [compareTopicA, setCompareTopicA] = useState<string>("Inteligencia Artificial");
  const [compareTopicB, setCompareTopicB] = useState<string>("Criptomonedas");
  const [compareData, setCompareData] = useState<CompareData | null>(null);
  const [compareLoading, setCompareLoading] = useState<boolean>(false);

  const [sentimentFilter, setSentimentFilter] = useState<SentimentFilter>("all");
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [feedSearch, setFeedSearch] = useState<string>("");

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const [loading, setLoading] = useState<boolean>(true);
  const [serverWaking, setServerWaking] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [togglingSim, setTogglingSim] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState<Set<string>>(new Set());

  const activeTopicRef = useRef(activeTopic);
  activeTopicRef.current = activeTopic;

  const compareRef = useRef({ compareMode, compareTopicA, compareTopicB });
  compareRef.current = { compareMode, compareTopicA, compareTopicB };

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadTopicData = useCallback(async (topic: string) => {
    try {
      setError(null);
      const [mentionsData, analyticsData] = await Promise.all([
        api.getMentions(topic, 140),
        api.getAnalytics(topic),
      ]);
      setMentions(mentionsData);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo conectar con el servidor de PulseRadar."
      );
    }
  }, []);

  const loadComparisonData = useCallback(async (topicA: string, topicB: string) => {
    if (!topicA || !topicB) return;
    setCompareLoading(true);
    try {
      const data = await api.compareTopics(topicA, topicB);
      setCompareData(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al comparar temas.");
    } finally {
      setCompareLoading(false);
    }
  }, [showToast]);

  const loadTopics = useCallback(async () => {
    try {
      const data = await api.getTopics();
      setTopics(data);
      return data;
    } catch {
      return [];
    }
  }, []);

  // Initial bootstrap with gentle retry support for Render free-tier cold starts
  useEffect(() => {
    let mounted = true;
    const wakeTimer = window.setTimeout(() => {
      if (mounted) setServerWaking(true);
    }, 2400);

    (async () => {
      setLoading(true);
      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        if (!mounted) return;
        try {
          const [topicList, simStatus] = await Promise.all([
            api.getTopics(),
            api.getSimulationStatus(),
          ]);
          if (!mounted) return;
          window.clearTimeout(wakeTimer);
          setServerWaking(false);
          setTopics(topicList);
          setSimulation(simStatus);

          const initialTopic =
            topicList.length > 0 ? topicList[0].name : "Inteligencia Artificial";
          setActiveTopic(initialTopic);
          setCompareTopicA(initialTopic);
          if (topicList.length > 1) {
            setCompareTopicB(topicList[1].name);
          }
          await loadTopicData(initialTopic);
          if (mounted) setLoading(false);
          return;
        } catch (err) {
          if (!mounted) return;
          setServerWaking(true);
          if (attempt < maxAttempts) {
            await new Promise((resolve) => window.setTimeout(resolve, 3000));
            continue;
          }
          setError(
            err instanceof Error
              ? err.message
              : `Backend no disponible en ${API_BASE_URL}`
          );
          setServerWaking(false);
          setLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
      window.clearTimeout(wakeTimer);
    };
  }, [loadTopicData]);

  // Persistent WebSocket with exponential backoff reconnection
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let allAnalyticsTimer: number | null = null;
    let compareRefreshTimer: number | null = null;
    let attempts = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setConnectionStatus("connecting");

      try {
        ws = new WebSocket(getWebSocketUrl());
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        attempts = 0;
        setConnectionStatus("connected");
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as WSMessage;
          if (msg.type === "connected") {
            setSimulation(msg.data.simulation);
            return;
          }

          if (msg.type === "simulation_status") {
            setSimulation(msg.data);
            return;
          }

          if (msg.type === "mention") {
            const incoming = msg.data;

            setTopics((prev) =>
              prev.map((t) =>
                t.name === incoming.topic
                  ? { ...t, mention_count: t.mention_count + 1 }
                  : t
              )
            );

            const current = activeTopicRef.current;
            const cmp = compareRef.current;
            const belongsToView = cmp.compareMode
              ? incoming.topic === cmp.compareTopicA || incoming.topic === cmp.compareTopicB
              : current === "all" || incoming.topic === current;

            if (belongsToView) {
              setMentions((prev) => {
                if (prev.some((m) => m.id === incoming.id)) return prev;
                return [incoming, ...prev].slice(0, 150);
              });

              setRecentIds((prev) => {
                const next = new Set(prev);
                next.add(incoming.id);
                return next;
              });
              window.setTimeout(() => {
                setRecentIds((prev) => {
                  const next = new Set(prev);
                  next.delete(incoming.id);
                  return next;
                });
              }, 2600);
            }

            if (
              cmp.compareMode &&
              (incoming.topic === cmp.compareTopicA || incoming.topic === cmp.compareTopicB)
            ) {
              if (compareRefreshTimer) window.clearTimeout(compareRefreshTimer);
              compareRefreshTimer = window.setTimeout(() => {
                api
                  .compareTopics(cmp.compareTopicA, cmp.compareTopicB)
                  .then(setCompareData)
                  .catch(() => {});
              }, 350);
            }
            return;
          }

          if (msg.type === "analytics_update") {
            const current = activeTopicRef.current;
            if (msg.topic === current) {
              setAnalytics(msg.data);
            } else if (current === "all") {
              if (allAnalyticsTimer) window.clearTimeout(allAnalyticsTimer);
              allAnalyticsTimer = window.setTimeout(() => {
                api.getAnalytics("all").then(setAnalytics).catch(() => {});
              }, 350);
            }
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        ws?.close();
      };

      ws.onclose = () => {
        if (pingTimer) window.clearInterval(pingTimer);
        if (!disposed) {
          setConnectionStatus("disconnected");
          scheduleReconnect();
        }
      };
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      attempts += 1;
      const delay = Math.min(1500 * Math.pow(1.6, attempts - 1), 10000);
      reconnectTimer = window.setTimeout(connect, delay);
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      if (allAnalyticsTimer) window.clearTimeout(allAnalyticsTimer);
      if (compareRefreshTimer) window.clearTimeout(compareRefreshTimer);
      ws?.close();
    };
  }, []);

  const selectTopic = useCallback(
    async (topic: string) => {
      setCompareMode(false);
      setActiveTopic(topic);
      setSelectedKeyword(null);
      setSentimentFilter("all");
      setFeedSearch("");
      await loadTopicData(topic);

      if (simulation.enabled && topic !== "all" && simulation.topic !== topic) {
        try {
          const updated = await api.toggleSimulation(true, topic);
          setSimulation(updated);
        } catch {
          // ignore
        }
      }
    },
    [loadTopicData, simulation.enabled, simulation.topic]
  );

  const addTopic = useCallback(
    async (rawName: string) => {
      const cleaned = rawName.trim();
      if (!cleaned) return;

      try {
        const created = await api.addTopic(cleaned);
        await loadTopics();
        setCompareMode(false);
        setActiveTopic(created.name);
        setSelectedKeyword(null);
        await loadTopicData(created.name);
        showToast(`Monitoreando "${created.name}". Consultando Google News RSS...`);

        if (simulation.enabled) {
          const updatedSim = await api.toggleSimulation(true, created.name);
          setSimulation(updatedSim);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Error al agregar el tema.");
      }
    },
    [loadTopicData, loadTopics, showToast, simulation.enabled]
  );

  const removeTopic = useCallback(
    async (name: string) => {
      try {
        await api.deleteTopic(name);
        const remaining = await loadTopics();
        if (activeTopic === name) {
          const fallback = remaining[0]?.name || "all";
          await selectTopic(fallback);
        }
        showToast(`Tema "${name}" eliminado del monitoreo.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "No se pudo eliminar el tema.");
      }
    },
    [activeTopic, loadTopics, selectTopic, showToast]
  );

  const toggleSimulation = useCallback(async () => {
    setTogglingSim(true);
    try {
      const targetTopic = compareMode
        ? compareTopicA
        : activeTopic === "all"
        ? topics[0]?.name || "Inteligencia Artificial"
        : activeTopic;
      const next = await api.toggleSimulation(!simulation.enabled, targetTopic);
      setSimulation(next);
      showToast(
        next.enabled
          ? `Modo Demo activado para "${next.topic}" (cada ${next.interval_seconds}s)`
          : "Modo Demo detenido."
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al cambiar Modo Demo.");
    } finally {
      setTogglingSim(false);
    }
  }, [activeTopic, compareMode, compareTopicA, showToast, simulation.enabled, topics]);

  const refreshRss = useCallback(async () => {
    const targetTopic = compareMode
      ? compareTopicA
      : activeTopic === "all"
      ? topics[0]?.name || "Inteligencia Artificial"
      : activeTopic;
    setRefreshing(true);
    try {
      const res = await api.refreshRss(targetTopic);
      await Promise.all([
        loadTopics(),
        compareMode
          ? loadComparisonData(compareTopicA, compareTopicB)
          : loadTopicData(activeTopic),
      ]);
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error consultando feeds RSS.");
    } finally {
      setRefreshing(false);
    }
  }, [
    activeTopic,
    compareMode,
    compareTopicA,
    compareTopicB,
    loadComparisonData,
    loadTopicData,
    loadTopics,
    showToast,
    topics,
  ]);

  // Executive Briefing handler
  const generateBriefing = useCallback(async () => {
    const target = compareMode ? compareTopicA : activeTopic;
    setBriefingOpen(true);
    setBriefingLoading(true);
    try {
      const result = await api.getBriefing(target, 30);
      setBriefing(result);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "No se pudo generar el briefing ejecutivo."
      );
    } finally {
      setBriefingLoading(false);
    }
  }, [activeTopic, compareMode, compareTopicA, showToast]);

  const closeBriefing = useCallback(() => {
    setBriefingOpen(false);
  }, []);

  // Compare Mode handlers
  const toggleCompareMode = useCallback(async () => {
    if (compareMode) {
      setCompareMode(false);
      await loadTopicData(activeTopic);
      return;
    }

    if (topics.length < 2) {
      showToast("Agrega al menos 2 temas para activar el Modo Comparativo.");
      return;
    }

    const topicA =
      activeTopic !== "all" && topics.some((t) => t.name === activeTopic)
        ? activeTopic
        : topics[0].name;
    const topicB =
      topics.find((t) => t.name !== topicA)?.name || topics[1]?.name || topicA;

    setCompareTopicA(topicA);
    setCompareTopicB(topicB);
    setCompareMode(true);
    await loadComparisonData(topicA, topicB);
  }, [activeTopic, compareMode, loadComparisonData, loadTopicData, showToast, topics]);

  const updateCompareTopics = useCallback(
    async (nextA: string, nextB: string) => {
      setCompareTopicA(nextA);
      setCompareTopicB(nextB);
      await loadComparisonData(nextA, nextB);
    },
    [loadComparisonData]
  );

  const filteredMentions = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    const kw = selectedKeyword?.trim().toLowerCase() || null;

    return mentions.filter((m) => {
      if (sentimentFilter !== "all" && m.sentiment !== sentimentFilter) return false;
      if (kw) {
        const hasKw =
          m.keywords.some((k) => k.toLowerCase() === kw) ||
          m.title.toLowerCase().includes(kw);
        if (!hasKw) return false;
      }
      if (q) {
        const matches =
          m.title.toLowerCase().includes(q) ||
          m.source.toLowerCase().includes(q) ||
          m.keywords.some((k) => k.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [feedSearch, mentions, selectedKeyword, sentimentFilter]);

  return {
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
    compareLoading,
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
  };
}
