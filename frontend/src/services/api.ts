import { API_BASE_URL, getWebSocketUrl } from "../config/env";
import type {
  AnalyticsData,
  BriefingData,
  CompareData,
  Mention,
  RefreshResponse,
  SimulationStatus,
  TopicItem,
} from "../types";

export { API_BASE_URL, getWebSocketUrl };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = String(errBody.detail);
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getTopics: () => request<TopicItem[]>("/api/topics"),

  addTopic: (name: string) =>
    request<TopicItem>("/api/topics", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  deleteTopic: (name: string) =>
    request<{ deleted: string }>(`/api/topics/${encodeURIComponent(name)}`, {
      method: "DELETE",
    }),

  getMentions: (topic: string, limit = 120) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (topic && topic !== "all") {
      params.set("topic", topic);
    }
    return request<Mention[]>(`/api/mentions?${params.toString()}`);
  },

  getAnalytics: (topic: string) => {
    const params = new URLSearchParams();
    if (topic && topic !== "all") {
      params.set("topic", topic);
    }
    const qs = params.toString();
    return request<AnalyticsData>(`/api/analytics${qs ? `?${qs}` : ""}`);
  },

  getBriefing: (topic: string, limit = 30) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (topic) {
      params.set("topic", topic);
    }
    return request<BriefingData>(`/api/briefing?${params.toString()}`);
  },

  compareTopics: (topicA: string, topicB: string) => {
    const params = new URLSearchParams({
      topic_a: topicA,
      topic_b: topicB,
    });
    return request<CompareData>(`/api/compare?${params.toString()}`);
  },

  refreshRss: (topic: string) =>
    request<RefreshResponse>(`/api/ingest/refresh?topic=${encodeURIComponent(topic)}`, {
      method: "POST",
    }),

  getSimulationStatus: () => request<SimulationStatus>("/api/simulation/status"),

  toggleSimulation: (enabled?: boolean, topic?: string) =>
    request<SimulationStatus>("/api/simulation/toggle", {
      method: "POST",
      body: JSON.stringify({ enabled, topic }),
    }),
};
