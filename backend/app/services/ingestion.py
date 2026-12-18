"""Unified mention ingestion pipeline: deduplicate -> NLP -> SQLite -> WS broadcast."""

from __future__ import annotations

import hashlib
import html
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Mention, Topic
from app.nlp.keywords import split_title_and_source
from app.nlp.llm_provider import analyze_mention_text
from app.schemas import MentionOut
from app.services.analytics import compute_analytics, mention_to_schema
from app.ws.manager import ws_manager

logger = logging.getLogger(__name__)


def build_content_hash(topic: str, title: str, url: str) -> str:
    """Create a stable deduplication hash from topic + normalized title."""
    norm_topic = re.sub(r"\s+", " ", topic.strip().lower())
    norm_title = re.sub(r"[^a-z0-9áéíóúüñ]+", " ", title.strip().lower()).strip()
    norm_url = url.strip().lower().split("?")[0]
    key = f"{norm_topic}|{norm_title}" if norm_title else f"{norm_topic}|{norm_url}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


async def ensure_topic_exists(session: AsyncSession, topic_name: str) -> Topic:
    cleaned = re.sub(r"\s+", " ", topic_name.strip())
    result = await session.execute(select(Topic).where(Topic.name == cleaned))
    existing = result.scalar_one_or_none()
    if existing is not None:
        if not existing.active:
            existing.active = True
            await session.commit()
        return existing

    # Case-insensitive fallback check
    all_topics = (await session.execute(select(Topic))).scalars().all()
    for t in all_topics:
        if t.name.lower() == cleaned.lower():
            if not t.active:
                t.active = True
                await session.commit()
            return t

    new_topic = Topic(name=cleaned, active=True)
    session.add(new_topic)
    await session.commit()
    await session.refresh(new_topic)
    return new_topic


def build_fallback_summary(
    *,
    title: str,
    source: str,
    topic: str,
    sentiment: str = "neutral",
    is_simulated: bool = False,
) -> str:
    """Create a clean, readable editorial preview when RSS only includes headline metadata."""
    clean_source = source or "Google News"
    if is_simulated:
        tone_text = {
            "positive": "un tono favorable impulsado por señales de avance y confianza en el sector",
            "negative": "un tono adverso marcado por alertas, riesgos o tensión en la conversación",
            "neutral": "un enfoque informativo equilibrado sin sesgos marcados",
        }.get(sentiment, "un enfoque informativo en monitoreo")
        return (
            f"Cobertura simulada atribuida a {clean_source} dentro del canal «{topic}». "
            f"El titular «{title}» refleja {tone_text} para probar la respuesta del radar en tiempo real."
        )
    return (
        f"Publicación indexada desde {clean_source} en el canal «{topic}». "
        f"El feed RSS no incluyó un párrafo de cuerpo adicional más allá del titular; "
        f"puedes abrir la publicación original para leer la nota completa en el medio."
    )


def clean_html_summary(
    raw_summary: str,
    *,
    title: str = "",
    source: str = "",
    topic: str = "",
    sentiment: str = "neutral",
    is_simulated: bool = False,
    max_length: int = 420,
) -> str:
    """Strip HTML tags/entities and return a crisp summary, avoiding verbatim title echoes."""
    if raw_summary:
        # Remove HTML tags and decode entities
        no_tags = re.sub(r"<[^>]+>", " ", raw_summary)
        decoded = html.unescape(no_tags)
        cleaned = re.sub(r"\s+", " ", decoded).strip()

        # Check if Google News RSS simply echoed "Title Source"
        norm_cleaned = re.sub(r"[^a-z0-9áéíóúüñ]+", " ", cleaned.lower()).strip()
        norm_title = re.sub(r"[^a-z0-9áéíóúüñ]+", " ", title.lower()).strip()
        norm_source = re.sub(r"[^a-z0-9áéíóúüñ]+", " ", source.lower()).strip()
        remainder = norm_cleaned
        if norm_title and remainder.startswith(norm_title):
            remainder = remainder[len(norm_title) :].strip()
        if norm_source and remainder.endswith(norm_source):
            remainder = remainder[: -len(norm_source)].strip()

        if cleaned and len(remainder) >= 24:
            if len(cleaned) > max_length:
                return cleaned[: max_length - 1].rstrip() + "…"
            return cleaned

    return build_fallback_summary(
        title=title,
        source=source,
        topic=topic,
        sentiment=sentiment,
        is_simulated=is_simulated,
    )


async def ingest_mention(
    session: AsyncSession,
    *,
    topic: str,
    raw_title: str,
    source: str,
    url: str,
    raw_summary: str = "",
    published_at: Optional[datetime] = None,
    is_simulated: bool = False,
    broadcast: bool = True,
) -> Optional[MentionOut]:
    """Process, persist (if not duplicate), and optionally broadcast a single mention."""
    clean_title, extracted_source = split_title_and_source(raw_title, default_source=source)
    if not clean_title:
        return None

    final_source = extracted_source if source == "Google News" else source
    content_hash = build_content_hash(topic, clean_title, url)

    # Fast deduplication lookup before running NLP
    existing = await session.execute(
        select(Mention.id).where(Mention.content_hash == content_hash)
    )
    if existing.scalar_one_or_none() is not None:
        return None

    analysis = await analyze_mention_text(clean_title, topic=topic)
    clean_summary = clean_html_summary(
        raw_summary,
        title=clean_title,
        source=final_source or "Google News",
        topic=topic,
        sentiment=analysis.sentiment,
        is_simulated=is_simulated,
    )
    now = datetime.now(timezone.utc)
    pub_dt = published_at if published_at is not None else now
    if pub_dt.tzinfo is None:
        pub_dt = pub_dt.replace(tzinfo=timezone.utc)

    row = Mention(
        id=str(uuid.uuid4()),
        topic=topic,
        title=clean_title,
        summary=clean_summary,
        source=final_source or "Google News",
        url=url,
        content_hash=content_hash,
        sentiment=analysis.sentiment,
        score=analysis.score,
        keywords_json=json.dumps(analysis.keywords, ensure_ascii=False),
        matched_terms_json=json.dumps(analysis.matched_terms, ensure_ascii=False),
        published_at=pub_dt,
        created_at=now,
        is_simulated=is_simulated,
    )

    session.add(row)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        return None

    mention_out = mention_to_schema(row)

    if broadcast and ws_manager.active_count > 0:
        await ws_manager.broadcast(
            {
                "type": "mention",
                "data": mention_out.model_dump(),
            }
        )
        analytics_topic = await compute_analytics(session, topic=topic)
        await ws_manager.broadcast(
            {
                "type": "analytics_update",
                "topic": topic,
                "data": analytics_topic.model_dump(),
            }
        )

    return mention_out
