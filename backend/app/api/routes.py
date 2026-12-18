"""REST API routes for PulseRadar."""

from __future__ import annotations

import asyncio
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.database import get_db
from app.db.models import Mention, Topic
from app.schemas import (
    AnalyticsOut,
    BriefingOut,
    CompareOut,
    MentionOut,
    RefreshResponse,
    SimulationStatus,
    SimulationToggleRequest,
    TopicCreate,
    TopicOut,
)
from app.services.analytics import (
    compute_analytics,
    compute_comparison,
    format_iso_utc,
    mention_to_schema,
)
from app.services.briefing import generate_briefing
from app.services.ingestion import ensure_topic_exists
from app.workers.demo_worker import demo_worker
from app.workers.rss_worker import rss_worker
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api", tags=["PulseRadar"])


@router.get("/health")
async def health_check() -> dict:
    settings = get_settings()
    provider = (
        f"llm:{settings.llm_model}"
        if settings.nlp_provider.lower() == "openai" and settings.llm_api_key
        else "local (VADER + Spanish Lexicon)"
    )
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "nlp_provider": provider,
        "ws_connections": ws_manager.active_count,
        "simulation_enabled": demo_worker.status().enabled,
    }


@router.get("/topics", response_model=List[TopicOut])
async def list_topics(db: AsyncSession = Depends(get_db)) -> List[TopicOut]:
    topics_res = await db.execute(select(Topic).order_by(Topic.id.asc()))
    topics = list(topics_res.scalars().all())

    stats_res = await db.execute(
        select(
            Mention.topic,
            func.count(Mention.id),
            func.avg(Mention.score),
        ).group_by(Mention.topic)
    )
    stats_map = {
        row[0]: (int(row[1]), round(float(row[2] or 0.0), 2)) for row in stats_res.all()
    }

    output: List[TopicOut] = []
    for t in topics:
        count, avg_score = stats_map.get(t.name, (0, 0.0))
        output.append(
            TopicOut(
                id=t.id,
                name=t.name,
                active=t.active,
                mention_count=count,
                avg_score=avg_score,
                created_at=format_iso_utc(t.created_at),
            )
        )
    return output


@router.post("/topics", response_model=TopicOut, status_code=201)
async def create_or_activate_topic(
    payload: TopicCreate,
    db: AsyncSession = Depends(get_db),
) -> TopicOut:
    cleaned = payload.name.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="El tema no puede estar vacío.")

    topic = await ensure_topic_exists(db, cleaned)

    # Trigger immediate background RSS fetch so new topic populates quickly
    asyncio.create_task(rss_worker.fetch_topic_now(topic.name, broadcast=True))

    stats_res = await db.execute(
        select(func.count(Mention.id), func.avg(Mention.score)).where(Mention.topic == topic.name)
    )
    count, avg_score = stats_res.one()
    return TopicOut(
        id=topic.id,
        name=topic.name,
        active=topic.active,
        mention_count=int(count or 0),
        avg_score=round(float(avg_score or 0.0), 2),
        created_at=format_iso_utc(topic.created_at),
    )


@router.delete("/topics/{topic_name}")
async def delete_topic(topic_name: str, db: AsyncSession = Depends(get_db)) -> dict:
    res = await db.execute(select(Topic).where(Topic.name == topic_name))
    topic = res.scalar_one_or_none()
    if topic is None:
        raise HTTPException(status_code=404, detail="Tema no encontrado.")

    await db.execute(delete(Topic).where(Topic.id == topic.id))
    await db.commit()
    return {"deleted": topic_name}


@router.get("/mentions", response_model=List[MentionOut])
async def list_mentions(
    topic: Optional[str] = Query(default=None, description="Filtrar por tema"),
    sentiment: Optional[str] = Query(
        default=None,
        description="Filtrar por sentimiento: all | positive | neutral | negative",
    ),
    keyword: Optional[str] = Query(default=None, description="Filtrar por palabra clave"),
    search: Optional[str] = Query(default=None, description="Búsqueda en título o fuente"),
    limit: int = Query(default=100, ge=1, le=300),
    db: AsyncSession = Depends(get_db),
) -> List[MentionOut]:
    stmt = select(Mention).order_by(desc(Mention.created_at)).limit(limit)

    if topic and topic.lower() != "all":
        stmt = stmt.where(Mention.topic == topic)
    if sentiment and sentiment.lower() in ("positive", "neutral", "negative"):
        stmt = stmt.where(Mention.sentiment == sentiment.lower())

    rows = list((await db.execute(stmt)).scalars().all())
    mentions = [mention_to_schema(r) for r in rows]

    if keyword:
        kw_low = keyword.strip().lower()
        mentions = [
            m
            for m in mentions
            if any(kw.lower() == kw_low for kw in m.keywords) or kw_low in m.title.lower()
        ]

    if search:
        q = search.strip().lower()
        mentions = [
            m
            for m in mentions
            if q in m.title.lower()
            or q in m.source.lower()
            or any(q in kw.lower() for kw in m.keywords)
        ]

    return mentions


@router.get("/analytics", response_model=AnalyticsOut)
async def get_analytics(
    topic: Optional[str] = Query(default=None, description="Tema a analizar"),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsOut:
    return await compute_analytics(db, topic=topic)


@router.get("/briefing", response_model=BriefingOut)
async def get_executive_briefing(
    topic: Optional[str] = Query(
        default=None,
        description="Tema a sintetizar (o 'all' para vista global)",
    ),
    limit: int = Query(default=30, ge=5, le=100),
    db: AsyncSession = Depends(get_db),
) -> BriefingOut:
    return await generate_briefing(db, topic=topic, limit=limit)


@router.get("/compare", response_model=CompareOut)
async def compare_topics(
    topic_a: str = Query(..., min_length=1, description="Primer tema (Tema A)"),
    topic_b: str = Query(..., min_length=1, description="Segundo tema (Tema B)"),
    db: AsyncSession = Depends(get_db),
) -> CompareOut:
    a = topic_a.strip()
    b = topic_b.strip()
    if not a or not b:
        raise HTTPException(
            status_code=400,
            detail="Debes indicar tanto topic_a como topic_b para comparar.",
        )
    return await compute_comparison(db, topic_a=a, topic_b=b)


@router.post("/ingest/refresh", response_model=RefreshResponse)
async def refresh_rss_for_topic(
    topic: str = Query(..., min_length=1, description="Tema para consultar RSS ahora"),
    db: AsyncSession = Depends(get_db),
) -> RefreshResponse:
    ensured = await ensure_topic_exists(db, topic)
    ingested = await rss_worker.fetch_topic_now(ensured.name, broadcast=True)
    return RefreshResponse(
        topic=ensured.name,
        ingested_count=ingested,
        message=(
            f"Se ingirieron {ingested} nuevas menciones reales para '{ensured.name}'."
            if ingested > 0
            else f"Feeds RSS consultados para '{ensured.name}'. No se encontraron duplicados nuevos."
        ),
    )


@router.get("/simulation/status", response_model=SimulationStatus)
async def get_simulation_status() -> SimulationStatus:
    return demo_worker.status()


@router.post("/simulation/toggle", response_model=SimulationStatus)
async def toggle_simulation(
    payload: Optional[SimulationToggleRequest] = None,
) -> SimulationStatus:
    req = payload or SimulationToggleRequest()
    return await demo_worker.set_state(enabled=req.enabled, topic=req.topic)
