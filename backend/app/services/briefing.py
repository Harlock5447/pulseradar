"""Executive Briefing generator (optional LLM with robust local extractive Spanish fallback)."""

from __future__ import annotations

import json
import logging
from collections import Counter
from datetime import datetime, timezone
from typing import List, Optional

import httpx
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.models import Mention
from app.nlp.keywords import aggregate_trending_keywords
from app.schemas import BriefingOut, TopImpactMention
from app.services.analytics import format_iso_utc

logger = logging.getLogger(__name__)


def _select_top_impact_mention(rows: List[Mention]) -> Optional[TopImpactMention]:
    if not rows:
        return None
    # Highest absolute polarity wins; ties prefer newer mentions (rows already newest-first)
    best = max(rows, key=lambda r: (abs(float(r.score)), r.created_at))
    return TopImpactMention(
        id=best.id,
        title=best.title,
        source=best.source,
        url=best.url,
        sentiment=best.sentiment,  # type: ignore[arg-type]
        score=round(float(best.score), 2),
        published_at=format_iso_utc(best.published_at),
    )


def _build_local_extractive_briefing(
    topic_label: str,
    rows: List[Mention],
) -> BriefingOut:
    now_iso = format_iso_utc(datetime.now(timezone.utc))
    total = len(rows)

    if total == 0:
        return BriefingOut(
            topic=topic_label,
            sample_size=0,
            headline=f"Sin actividad reciente registrada para {topic_label}",
            summary=(
                f"Todavía no hay menciones analizadas para {topic_label}. "
                "Actualiza los feeds RSS o activa el Modo Demo para generar un briefing ejecutivo en tiempo real."
            ),
            key_drivers=[
                "No se detectaron palabras clave activas en la ventana actual.",
                "Sin fuentes editoriales reportando menciones para este filtro.",
                "Ejecuta una consulta RSS o inicia la simulación para poblar el radar.",
            ],
            top_impact_mention=None,
            generated_at=now_iso,
            engine="local-extractive",
        )

    pos = sum(1 for r in rows if r.sentiment == "positive")
    neu = sum(1 for r in rows if r.sentiment == "neutral")
    neg = sum(1 for r in rows if r.sentiment == "negative")
    pos_pct = round((pos / total) * 100, 1)
    neu_pct = round((neu / total) * 100, 1)
    neg_pct = round((neg / total) * 100, 1)
    avg_score = round(sum(float(r.score) for r in rows) / total, 2)

    # Momentum: compare newer half vs older half of the sample
    split_idx = max(1, total // 2)
    recent_half = rows[:split_idx]
    older_half = rows[split_idx:] if total > 1 else rows
    recent_avg = sum(float(r.score) for r in recent_half) / len(recent_half)
    older_avg = sum(float(r.score) for r in older_half) / len(older_half)
    delta = round(recent_avg - older_avg, 2)

    # Dominant sources
    source_counts = Counter(r.source for r in rows if r.source)
    top_sources = [src for src, _ in source_counts.most_common(2)]
    sources_phrase = (
        f"{top_sources[0]} y {top_sources[1]}"
        if len(top_sources) >= 2
        else (top_sources[0] if top_sources else "medios monitoreados")
    )

    # Top trending keywords within the sample
    kw_inputs = []
    for r in rows:
        try:
            kws = json.loads(r.keywords_json) if r.keywords_json else []
        except json.JSONDecodeError:
            kws = []
        kw_inputs.append((kws, float(r.score)))
    top_kws = aggregate_trending_keywords(kw_inputs, top_n=6)

    # Build editorial headline
    lead_kw = top_kws[0].keyword if top_kws else topic_label
    if avg_score >= 0.20 or pos_pct >= 55:
        headline = f"Clima favorable en {topic_label} impulsado por cobertura sobre {lead_kw}"
    elif avg_score <= -0.20 or neg_pct >= 55:
        headline = f"Presión negativa en {topic_label} con foco crítico en {lead_kw}"
    elif delta >= 0.15:
        headline = f"Repunte de percepción en {topic_label} tras giro reciente en titulares"
    elif delta <= -0.15:
        headline = f"Deterioro reciente en {topic_label} eleva cautela en la conversación"
    else:
        headline = f"Pulso equilibrado en {topic_label} con señales mixtas alrededor de {lead_kw}"

    # Build 2-3 sentence summary
    score_str = f"+{avg_score:.2f}" if avg_score > 0 else f"{avg_score:.2f}"
    if delta >= 0.12:
        trend_clause = (
            f"En el tramo más reciente el sentimiento repuntó (+{delta:.2f} frente a la ventana previa), "
            "mostrando una mejora en el tono de la cobertura."
        )
    elif delta <= -0.12:
        trend_clause = (
            f"El pulso reciente muestra un retroceso ({delta:.2f} respecto a la primera mitad de la muestra), "
            "reflejando un aumento de titulares críticos o de riesgo."
        )
    else:
        trend_clause = (
            "La polaridad se ha mantenido estable durante la ventana reciente sin quiebres bruscos."
        )

    summary = (
        f"Sobre las últimas {total} menciones de {topic_label}, el índice promedio se ubica en {score_str} "
        f"({pos_pct}% positivo, {neu_pct}% neutral y {neg_pct}% negativo), con mayor volumen procedente de {sources_phrase}. "
        f"{trend_clause}"
    )

    # Build 3 concrete key drivers
    key_drivers: List[str] = []
    for kw in top_kws[:3]:
        kw_sign = f"+{kw.avg_score:.2f}" if kw.avg_score > 0 else f"{kw.avg_score:.2f}"
        if kw.avg_score >= 0.15:
            tone_desc = "tracciona en positivo"
        elif kw.avg_score <= -0.15:
            tone_desc = "presiona el sentimiento a la baja"
        else:
            tone_desc = "concentra cobertura informativa neutral"
        key_drivers.append(
            f"#{kw.keyword} ({kw.count} menciones, score {kw_sign}): {tone_desc}."
        )

    # Guarantee 3 clear executive drivers even on very small samples
    if len(key_drivers) < 3:
        key_drivers.append(
            f"Distribución de tono: {pos} positivas, {neu} neutrales y {neg} negativas en la muestra."
        )
    if len(key_drivers) < 3 and top_sources:
        key_drivers.append(
            f"Fuentes líderes en volumen: {sources_phrase} ({source_counts[top_sources[0]]} publicaciones principales)."
        )
    while len(key_drivers) < 3:
        key_drivers.append(
            f"Índice medio actual de {score_str} con variación reciente de {delta:+.2f}."
        )

    return BriefingOut(
        topic=topic_label,
        sample_size=total,
        headline=headline,
        summary=summary,
        key_drivers=key_drivers[:3],
        top_impact_mention=_select_top_impact_mention(rows),
        generated_at=now_iso,
        engine="local-extractive",
    )


async def _try_llm_briefing(
    topic_label: str,
    rows: List[Mention],
    local_fallback: BriefingOut,
) -> Optional[BriefingOut]:
    settings = get_settings()
    if not settings.llm_api_key or not rows:
        return None

    snippets = [
        f"- [{r.sentiment} {float(r.score):+.2f}] ({r.source}) {r.title}"
        for r in rows[:25]
    ]
    url = settings.llm_base_url.rstrip("/") + "/chat/completions"
    prompt = (
        f"Redacta un briefing ejecutivo breve en español sobre '{topic_label}' "
        f"basado en estas últimas {len(rows)} menciones:\n"
        + "\n".join(snippets)
        + "\n\nResponde SOLO con un objeto JSON válido con estas claves exactas:\n"
        '{"headline": "<titular corto>", "summary": "<párrafo de 2-3 líneas>", '
        '"key_drivers": ["punto 1", "punto 2", "punto 3"]}'
    )

    payload = {
        "model": settings.llm_model,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "system",
                "content": "Eres un analista editorial financiero y tecnológico conciso y riguroso.",
            },
            {"role": "user", "content": prompt},
        ],
    }
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            parsed = json.loads(data["choices"][0]["message"]["content"])

            headline = str(parsed.get("headline") or "").strip() or local_fallback.headline
            summary = str(parsed.get("summary") or "").strip() or local_fallback.summary
            raw_drivers = parsed.get("key_drivers") or []
            drivers = [str(d).strip() for d in raw_drivers if str(d).strip()][:3]
            if len(drivers) < 3:
                drivers = local_fallback.key_drivers

            return BriefingOut(
                topic=topic_label,
                sample_size=len(rows),
                headline=headline,
                summary=summary,
                key_drivers=drivers,
                top_impact_mention=local_fallback.top_impact_mention,
                generated_at=format_iso_utc(datetime.now(timezone.utc)),
                engine="llm",
            )
    except Exception as exc:  # pragma: no cover - external network fallback
        logger.warning("LLM briefing failed, using local extractive briefing: %s", exc)
        return None


async def generate_briefing(
    session: AsyncSession,
    topic: Optional[str] = None,
    limit: int = 30,
) -> BriefingOut:
    """Generate a structured executive briefing using optional LLM or local extractive engine."""
    is_global = not topic or topic.strip().lower() == "all"
    topic_label = "Panorama Global" if is_global else topic.strip()

    stmt = select(Mention).order_by(desc(Mention.created_at)).limit(limit)
    if not is_global:
        stmt = stmt.where(Mention.topic == topic_label)

    rows = list((await session.execute(stmt)).scalars().all())
    local_briefing = _build_local_extractive_briefing(topic_label, rows)

    llm_briefing = await _try_llm_briefing(topic_label, rows, local_briefing)
    return llm_briefing if llm_briefing is not None else local_briefing
