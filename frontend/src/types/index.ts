export type SentimentLabel = "positive" | "neutral" | "negative";
export type SentimentFilter = "all" | SentimentLabel;
export type AlertLevel = "normal" | "warning" | "critical";
export type ConnectionStatus = "connected" | "connecting" | "disconnected";
export type BriefingEngine = "llm" | "local-extractive";

export interface MatchedTerm {
  term: string;
  polarity: "positive" | "negative";
  weight: number;
}

export interface Mention {
  id: string;
  topic: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  sentiment: SentimentLabel;
  score: number;
  keywords: string[];
  matched_terms: MatchedTerm[];
  is_simulated: boolean;
  published_at: string;
}

export interface TopicItem {
  id: number;
  name: string;
  active: boolean;
  mention_count: number;
  avg_score: number;
  created_at: string;
}

export interface SentimentDistribution {
  positive: number;
  neutral: number;
  negative: number;
  positive_pct: number;
  neutral_pct: number;
  negative_pct: number;
}

export interface TimelinePoint {
  timestamp: string;
  label: string;
  avg_score: number;
  count: number;
  positive: number;
  neutral: number;
  negative: number;
}

export interface KeywordTrend {
  keyword: string;
  count: number;
  avg_score: number;
}

export interface AlertStatus {
  level: AlertLevel;
  active: boolean;
  title: string;
  message: string;
  negative_ratio: number;
  window_size: number;
  spike_detected: boolean;
  threshold: number;
}

export interface AnalyticsData {
  topic: string | null;
  total_mentions: number;
  avg_score: number;
  distribution: SentimentDistribution;
  timeline: TimelinePoint[];
  trending_keywords: KeywordTrend[];
  alert: AlertStatus;
  updated_at: string;
}

export interface TopImpactMention {
  id: string;
  title: string;
  source: string;
  url: string;
  sentiment: SentimentLabel;
  score: number;
  published_at: string;
}

export interface BriefingData {
  topic: string;
  sample_size: number;
  headline: string;
  summary: string;
  key_drivers: string[];
  top_impact_mention: TopImpactMention | null;
  generated_at: string;
  engine: BriefingEngine;
}

export interface TopicSummary {
  topic: string;
  total_mentions: number;
  avg_score: number;
  distribution: SentimentDistribution;
  alert: AlertStatus;
  top_keywords: string[];
}

export interface CompareTimelinePoint {
  timestamp: string;
  label: string;
  score_a: number | null;
  score_b: number | null;
  count_a: number;
  count_b: number;
}

export interface CompareData {
  topic_a: TopicSummary;
  topic_b: TopicSummary;
  leader: string;
  score_delta: number;
  timeline: CompareTimelinePoint[];
  updated_at: string;
}

export interface SimulationStatus {
  enabled: boolean;
  topic: string;
  interval_seconds: number;
  injected_count: number;
}

export interface RefreshResponse {
  topic: string;
  ingested_count: number;
  message: string;
}

export type WSMessage =
  | { type: "connected"; data: { message: string; simulation: SimulationStatus } }
  | { type: "mention"; data: Mention }
  | { type: "analytics_update"; topic: string; data: AnalyticsData }
  | { type: "simulation_status"; data: SimulationStatus }
  | { type: "pong" };
