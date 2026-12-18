"""Analytics aggregation service: KPIs, adaptive timeline, trending keywords, alerts, and comparison."""

from __future__ import annotations

import json
from collections import OrderedDict
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.models import Mention
from app.nlp.alerts import evaluate_alerts
from app.nlp.keywords import aggregate_trending_keywords
from app.nlp.sentiment import extract_matched_terms_local
from app.schemas import (
    AnalyticsOut,
    CompareOut,
    CompareTimelinePoint,
    MatchedTerm,
    MentionOut,
    SentimentDistribution,
    TimelinePoint,
    TopicSummary,
)


def format_iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def mention_to_schema(row: Mention) -> MentionOut:
    try:
        keywords = json.loads(row.keywords_json) if row.keywords_json else []
    except json.JSONDecodeError:
        keywords = []

    raw_matched = []
    if getattr(row, "matched_terms_json", None):
        try:
            raw_matched = json.loads(row.matched_terms_json)
        except json.JSONDecodeError:
            raw_matched = []
    if not raw_matched:
        raw_matched = extract_matched_terms_local(row.title)

    matched_terms: List[MatchedTerm] = []
    for item in raw_matched:
        if isinstance(item, dict) and item.get("term") and item.get("polarity") in ("positive", "negative"):
            try:
                matched_terms.append(
                    MatchedTerm(
                        term=str(item["term"]),
                        polarity=item["polarity"],
                        weight=round(max(-1.0, min(1.0, float(item.get("weight", 0.0)))), 2),
                    )
                )
            except Exception:
                continue

    is_sim = bool(getattr(row, "is_simulated", False))
    summary = (getattr(row, "summary", "") or "").strip()
    if not summary:
        if is_sim:
            summary = (
                f"Publicación generada en Modo Demo atribuida a {row.source} dentro del canal "
                f"«{row.topic}». Refleja la polaridad detectada para observar la telemetría en vivo."
            )
        else:
            summary = (
                f"Publicación indexada desde {row.source} en el canal «{row.topic}». "
                f"El feed RSS no incluyó extracto adicional; abre el enlace original para consultar el artículo completo."
            )

    return MentionOut(
        id=row.id,
        topic=row.topic,
        title=row.title,
        summary=summary,
        source=row.source,
        url=row.url,
        sentiment=row.sentiment,  # type: ignore[arg-type]
        score=round(float(row.score), 2),
        keywords=keywords,
        matched_terms=matched_terms,
        is_simulated=is_sim,
        published_at=format_iso_utc(row.published_at),
    )


def _choose_label_format(span_seconds: float) -> str:
    if span_seconds <= 300:
        return "%H:%M:%S"
    if span_seconds <= 86400:
        return "%H:%M"
    return "%d/%m %H:%M"


def _select_time_axis(rows_oldest_first: List[Mention]) -> tuple[List[Mention], bool]:
    """Return chronologically ordered mentions and whether to label with published_at.

    Uses created_at so real-time Demo Mode and live RSS arrivals always move the right edge.
    Falls back to published_at only when all rows were inserted in a single <30s burst
    whose publication dates span a wider window.
    """
    if len(rows_oldest_first) <= 1:
        return rows_oldest_first, False

    created_span = (
        _as_utc(rows_oldest_first[-1].created_at)
        - _as_utc(rows_oldest_first[0].created_at)
    ).total_seconds()

    if created_span < 30.0:
        pub_sorted = sorted(
            rows_oldest_first,
            key=lambda r: (_as_utc(r.published_at), _as_utc(r.created_at)),
        )
        pub_span = (
            _as_utc(pub_sorted[-1].published_at) - _as_utc(pub_sorted[0].published_at)
        ).total_seconds()
        if pub_span >= 30.0:
            return pub_sorted, True

    return rows_oldest_first, False


def _partition_chronological_groups(
    items: List,
    get_ts,
    min_points: int = 18,
    target_points: int = 22,
    max_points: int = 24,
) -> List[tuple[datetime, List]]:
    """Adaptively group sorted items into 18..24 chronological intervals/blocks.

    Tries uniform time-window bucketing first; when mentions arrive in bursts (such as
    periodic RSS batches or rapid Demo Mode streams), falls back to balanced consecutive
    chronological blocks so the signal always renders sharp, real-time peaks.
    """
    n = len(items)
    if n == 0:
        return []

    if n < min_points:
        return [(get_ts(item), [item]) for item in items]

    first_ts = get_ts(items[0])
    last_ts = get_ts(items[-1])
    span_seconds = max((last_ts - first_ts).total_seconds(), 0.0)

    if span_seconds >= target_points:
        bucket_seconds = max(1, int(span_seconds // target_points))
        time_buckets: "OrderedDict[int, List]" = OrderedDict()
        for item in items:
            epoch = int(get_ts(item).timestamp())
            bucket_key = epoch - (epoch % bucket_seconds)
            time_buckets.setdefault(bucket_key, []).append(item)

        if min_points <= len(time_buckets) <= max_points:
            return [
                (datetime.fromtimestamp(bucket_epoch, tz=timezone.utc), group)
                for bucket_epoch, group in time_buckets.items()
            ]

    # Balanced consecutive chronological blocks (always 18..24 points when n >= 18)
    num_blocks = min(n, target_points)
    groups: List[tuple[datetime, List]] = []
    for idx in range(num_blocks):
        start = (idx * n) // num_blocks
        end = ((idx + 1) * n) // num_blocks
        chunk = items[start:end]
        if chunk:
            groups.append((get_ts(chunk[-1]), chunk))
    return groups


def _build_timeline(
    rows_oldest_first: List[Mention],
    target_points: int = 22,
    recent_window: int = 96,
) -> List[TimelinePoint]:
    """Build a high-resolution (18-24 point) adaptive timeline with sharp sentiment swings."""
    if not rows_oldest_first:
        return []

    recent = rows_oldest_first[-recent_window:]
    ordered, use_published = _select_time_axis(recent)
    get_ts = (
        (lambda r: _as_utc(r.published_at))
        if use_published
        else (lambda r: _as_utc(r.created_at))
    )

    groups = _partition_chronological_groups(
        ordered,
        get_ts=get_ts,
        min_points=18,
        target_points=target_points,
        max_points=24,
    )
    if not groups:
        return []

    span_seconds = max((groups[-1][0] - groups[0][0]).total_seconds(), 0.0)
    label_fmt = _choose_label_format(span_seconds)

    timeline: List[TimelinePoint] = []
    for dt, group in groups:
        pos = sum(1 for r in group if r.sentiment == "positive")
        neu = sum(1 for r in group if r.sentiment == "neutral")
        neg = sum(1 for r in group if r.sentiment == "negative")
        avg_s = round(sum(r.score for r in group) / len(group), 2)
        timeline.append(
            TimelinePoint(
                timestamp=format_iso_utc(dt),
                label=dt.strftime(label_fmt),
                avg_score=avg_s,
                count=len(group),
                positive=pos,
                neutral=neu,
                negative=neg,
            )
        )
    return timeline


def _build_aligned_compare_timeline(
    rows_a: List[Mention],
    rows_b: List[Mention],
    target_points: int = 22,
    recent_window_per_topic: int = 96,
) -> List[CompareTimelinePoint]:
    """Build a shared 18-24 point adaptive time axis aligning Topic A and Topic B."""
    recent_a = list(reversed(rows_a))[-recent_window_per_topic:]
    recent_b = list(reversed(rows_b))[-recent_window_per_topic:]

    combined = sorted(
        [(row, "a") for row in recent_a] + [(row, "b") for row in recent_b],
        key=lambda item: _as_utc(item[0].created_at),
    )
    if not combined:
        return []

    created_span = (
        _as_utc(combined[-1][0].created_at) - _as_utc(combined[0][0].created_at)
    ).total_seconds()
    use_published = False
    if created_span < 30.0 and len(combined) > 1:
        pub_sorted = sorted(
            combined,
            key=lambda item: (_as_utc(item[0].published_at), _as_utc(item[0].created_at)),
        )
        pub_span = (
            _as_utc(pub_sorted[-1][0].published_at) - _as_utc(pub_sorted[0][0].published_at)
        ).total_seconds()
        if pub_span >= 30.0:
            combined = pub_sorted
            use_published = True

    get_ts = (
        (lambda item: _as_utc(item[0].published_at))
        if use_published
        else (lambda item: _as_utc(item[0].created_at))
    )

    groups = _partition_chronological_groups(
        combined,
        get_ts=get_ts,
        min_points=18,
        target_points=target_points,
        max_points=24,
    )
    if not groups:
        return []

    span_seconds = max((groups[-1][0] - groups[0][0]).total_seconds(), 0.0)
    label_fmt = _choose_label_format(span_seconds)

    aligned: List[CompareTimelinePoint] = []
    for dt, chunk in groups:
        scores_a = [float(row.score) for row, side in chunk if side == "a"]
        scores_b = [float(row.score) for row, side in chunk if side == "b"]
        aligned.append(
            CompareTimelinePoint(
                timestamp=format_iso_utc(dt),
                label=dt.strftime(label_fmt),
                score_a=round(sum(scores_a) / len(scores_a), 2) if scores_a else None,
                score_b=round(sum(scores_b) / len(scores_b), 2) if scores_b else None,
                count_a=len(scores_a),
                count_b=len(scores_b),
            )
        )
    return aligned


async def compute_analytics(
    session: AsyncSession,
    topic: Optional[str] = None,
    limit: int = 300,
) -> AnalyticsOut:
    """Compute KPIs, distribution, timeline, top 10 keywords, and alerts."""
    settings = get_settings()

    stmt = select(Mention).order_by(desc(Mention.created_at)).limit(limit)
    if topic and topic.lower() != "all":
        stmt = stmt.where(Mention.topic == topic)

    result = await session.execute(stmt)
    rows_newest_first: List[Mention] = list(result.scalars().all())
    total = len(rows_newest_first)

    if total == 0:
        return AnalyticsOut(
            topic=topic,
            total_mentions=0,
            avg_score=0.0,
            distribution=SentimentDistribution(),
            timeline=[],
            trending_keywords=[],
            alert=evaluate_alerts(
                [],
                window_size=settings.alert_window_size,
                negative_threshold=settings.alert_negative_threshold,
            ),
            updated_at=format_iso_utc(datetime.now(timezone.utc)),
        )

    pos = sum(1 for r in rows_newest_first if r.sentiment == "positive")
    neu = sum(1 for r in rows_newest_first if r.sentiment == "neutral")
    neg = sum(1 for r in rows_newest_first if r.sentiment == "negative")
    avg_score = round(sum(r.score for r in rows_newest_first) / total, 2)

    distribution = SentimentDistribution(
        positive=pos,
        neutral=neu,
        negative=neg,
        positive_pct=round((pos / total) * 100, 1),
        neutral_pct=round((neu / total) * 100, 1),
        negative_pct=round((neg / total) * 100, 1),
    )

    keyword_inputs = []
    for r in rows_newest_first:
        try:
            kws = json.loads(r.keywords_json) if r.keywords_json else []
        except json.JSONDecodeError:
            kws = []
        keyword_inputs.append((kws, r.score))

    trending_keywords = aggregate_trending_keywords(keyword_inputs, top_n=10)

    alert_inputs = [(r.sentiment, r.score, r.created_at) for r in rows_newest_first]
    alert = evaluate_alerts(
        alert_inputs,
        window_size=settings.alert_window_size,
        negative_threshold=settings.alert_negative_threshold,
    )

    rows_oldest_first = list(reversed(rows_newest_first))
    timeline = _build_timeline(rows_oldest_first)

    return AnalyticsOut(
        topic=topic,
        total_mentions=total,
        avg_score=avg_score,
        distribution=distribution,
        timeline=timeline,
        trending_keywords=trending_keywords,
        alert=alert,
        updated_at=format_iso_utc(datetime.now(timezone.utc)),
    )


async def compute_comparison(
    session: AsyncSession,
    topic_a: str,
    topic_b: str,
    limit: int = 300,
) -> CompareOut:
    """Compute head-to-head KPIs and an aligned dual timeline for Topic A vs Topic B."""
    name_a = topic_a.strip()
    name_b = topic_b.strip()

    analytics_a = await compute_analytics(session, topic=name_a, limit=limit)
    analytics_b = await compute_analytics(session, topic=name_b, limit=limit)

    stmt_a = (
        select(Mention)
        .where(Mention.topic == name_a)
        .order_by(desc(Mention.created_at))
        .limit(limit)
    )
    stmt_b = (
        select(Mention)
        .where(Mention.topic == name_b)
        .order_by(desc(Mention.created_at))
        .limit(limit)
    )
    rows_a = list((await session.execute(stmt_a)).scalars().all())
    rows_b = list((await session.execute(stmt_b)).scalars().all())

    timeline = _build_aligned_compare_timeline(rows_a, rows_b)

    delta = round(analytics_a.avg_score - analytics_b.avg_score, 2)
    if analytics_a.total_mentions == 0 and analytics_b.total_mentions == 0:
        leader = "Sin datos"
    elif abs(delta) < 0.02:
        leader = "Empate"
    elif delta > 0:
        leader = name_a
    else:
        leader = name_b

    return CompareOut(
        topic_a=TopicSummary(
            topic=name_a,
            total_mentions=analytics_a.total_mentions,
            avg_score=analytics_a.avg_score,
            distribution=analytics_a.distribution,
            alert=analytics_a.alert,
            top_keywords=[k.keyword for k in analytics_a.trending_keywords[:5]],
        ),
        topic_b=TopicSummary(
            topic=name_b,
            total_mentions=analytics_b.total_mentions,
            avg_score=analytics_b.avg_score,
            distribution=analytics_b.distribution,
            alert=analytics_b.alert,
            top_keywords=[k.keyword for k in analytics_b.trending_keywords[:5]],
        ),
        leader=leader,
        score_delta=delta,
        timeline=timeline,
        updated_at=format_iso_utc(datetime.now(timezone.utc)),
    )
