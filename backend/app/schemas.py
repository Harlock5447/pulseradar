from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

SentimentLabel = Literal["positive", "neutral", "negative"]
AlertLevel = Literal["normal", "warning", "critical"]
BriefingEngine = Literal["llm", "local-extractive"]


class MatchedTerm(BaseModel):
    term: str
    polarity: Literal["positive", "negative"]
    weight: float = Field(..., ge=-1.0, le=1.0)


class MentionOut(BaseModel):
    """Canonical JSON schema for each mention across REST and WebSocket."""

    id: str
    topic: str
    title: str
    summary: str = ""
    source: str
    url: str
    sentiment: SentimentLabel
    score: float = Field(..., ge=-1.0, le=1.0)
    keywords: List[str] = Field(default_factory=list)
    matched_terms: List[MatchedTerm] = Field(default_factory=list)
    is_simulated: bool = False
    published_at: str


class TopicCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)


class TopicOut(BaseModel):
    id: int
    name: str
    active: bool
    mention_count: int = 0
    avg_score: float = 0.0
    created_at: str


class SentimentDistribution(BaseModel):
    positive: int = 0
    neutral: int = 0
    negative: int = 0
    positive_pct: float = 0.0
    neutral_pct: float = 0.0
    negative_pct: float = 0.0


class TimelinePoint(BaseModel):
    timestamp: str
    label: str
    avg_score: float
    count: int
    positive: int
    neutral: int
    negative: int


class KeywordTrend(BaseModel):
    keyword: str
    count: int
    avg_score: float


class AlertStatus(BaseModel):
    level: AlertLevel = "normal"
    active: bool = False
    title: str = "Sentimiento estable"
    message: str = "No se detectan anomalías ni picos de negatividad en la ventana reciente."
    negative_ratio: float = 0.0
    window_size: int = 0
    spike_detected: bool = False
    threshold: float = 0.60


class AnalyticsOut(BaseModel):
    topic: Optional[str] = None
    total_mentions: int = 0
    avg_score: float = 0.0
    distribution: SentimentDistribution = Field(default_factory=SentimentDistribution)
    timeline: List[TimelinePoint] = Field(default_factory=list)
    trending_keywords: List[KeywordTrend] = Field(default_factory=list)
    alert: AlertStatus = Field(default_factory=AlertStatus)
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")


class TopImpactMention(BaseModel):
    id: str
    title: str
    source: str
    url: str
    sentiment: SentimentLabel
    score: float = Field(..., ge=-1.0, le=1.0)
    published_at: str


class BriefingOut(BaseModel):
    topic: str
    sample_size: int = 0
    headline: str
    summary: str
    key_drivers: List[str] = Field(default_factory=list)
    top_impact_mention: Optional[TopImpactMention] = None
    generated_at: str
    engine: BriefingEngine = "local-extractive"


class TopicSummary(BaseModel):
    topic: str
    total_mentions: int = 0
    avg_score: float = 0.0
    distribution: SentimentDistribution = Field(default_factory=SentimentDistribution)
    alert: AlertStatus = Field(default_factory=AlertStatus)
    top_keywords: List[str] = Field(default_factory=list)


class CompareTimelinePoint(BaseModel):
    timestamp: str
    label: str
    score_a: Optional[float] = None
    score_b: Optional[float] = None
    count_a: int = 0
    count_b: int = 0


class CompareOut(BaseModel):
    topic_a: TopicSummary
    topic_b: TopicSummary
    leader: str
    score_delta: float
    timeline: List[CompareTimelinePoint] = Field(default_factory=list)
    updated_at: str


class SimulationToggleRequest(BaseModel):
    enabled: Optional[bool] = None
    topic: Optional[str] = None


class SimulationStatus(BaseModel):
    enabled: bool
    topic: str
    interval_seconds: float
    injected_count: int = 0


class RefreshResponse(BaseModel):
    topic: str
    ingested_count: int
    message: str
