"""Automated tests for PulseRadar NLP engine, alerts, deduplication, briefing, and compare API."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings
from app.db.database import get_db
from app.db.models import Base, Mention
from app.main import app
from app.nlp.alerts import evaluate_alerts
from app.nlp.keywords import aggregate_trending_keywords, extract_keywords, split_title_and_source
from app.nlp.sentiment import analyze_sentiment_local
from app.services.analytics import _build_aligned_compare_timeline, _build_timeline
from app.services.ingestion import build_content_hash, clean_html_summary


def test_spanish_positive_sentiment():
    res = analyze_sentiment_local(
        "Nueva herramienta de IA acelera diagnósticos médicos con éxito histórico"
    )
    assert res.sentiment == "positive"
    assert 0.15 <= res.score <= 1.0


def test_spanish_negative_sentiment_and_intensifier():
    res = analyze_sentiment_local(
        "Grave crisis y desplome masivo provocan pánico y fuertes pérdidas"
    )
    assert res.sentiment == "negative"
    assert -1.0 <= res.score <= -0.15


def test_spanish_negation_flips_polarity():
    pos = analyze_sentiment_local("El proyecto logra gran éxito y confianza")
    negated = analyze_sentiment_local("El proyecto no logra éxito y sin confianza")
    assert pos.score > negated.score


def test_english_sentiment_vader():
    res = analyze_sentiment_local(
        "Breakthrough AI platform achieves amazing performance and strong growth"
    )
    assert res.sentiment == "positive"
    assert res.score >= 0.15


def test_keyword_extraction_and_source_split():
    title, source = split_title_and_source(
        "Nueva herramienta de IA acelera diagnósticos médicos - El País",
        default_source="Google News",
    )
    assert title == "Nueva herramienta de IA acelera diagnósticos médicos"
    assert source == "El País"

    kws = extract_keywords(title, topic="Inteligencia Artificial")
    assert "IA" in kws
    assert len(kws) >= 2


def test_trending_keywords_aggregation():
    trends = aggregate_trending_keywords(
        [
            (["IA", "salud", "diagnósticos"], 0.8),
            (["IA", "mercados"], -0.4),
            (["IA", "salud"], 0.6),
        ],
        top_n=10,
    )
    assert trends[0].keyword == "IA"
    assert trends[0].count == 3
    assert trends[1].keyword.lower() == "salud"
    assert trends[1].count == 2


def test_alert_triggers_critical_above_60_percent_negative():
    now = datetime.now(timezone.utc)
    mentions = [
        ("negative", -0.7, now - timedelta(seconds=i * 10)) for i in range(7)
    ] + [
        ("positive", 0.5, now - timedelta(seconds=(i + 7) * 10)) for i in range(3)
    ]
    alert = evaluate_alerts(mentions, window_size=20, negative_threshold=0.60)
    assert alert.level == "critical"
    assert alert.active is True
    assert alert.negative_ratio == pytest.approx(0.7, rel=1e-2)


def test_alert_normal_when_balanced():
    now = datetime.now(timezone.utc)
    mentions = [
        ("positive", 0.6, now - timedelta(minutes=i * 3)) for i in range(6)
    ] + [
        ("neutral", 0.0, now - timedelta(minutes=(i + 6) * 3)) for i in range(3)
    ] + [
        ("negative", -0.5, now - timedelta(minutes=(i + 9) * 3)) for i in range(1)
    ]
    alert = evaluate_alerts(mentions, window_size=20, negative_threshold=0.60)
    assert alert.level == "normal"
    assert alert.active is False


def test_content_hash_deduplication_is_case_and_punctuation_insensitive():
    h1 = build_content_hash("Inteligencia Artificial", "Nueva IA acelera diagnósticos!", "https://a.com/1")
    h2 = build_content_hash("inteligencia artificial", "nueva ia acelera diagnósticos", "https://a.com/1?ref=rss")
    assert h1 == h2


@pytest.mark.asyncio
async def test_api_briefing_local_fallback_and_compare(monkeypatch):
    # Ensure no LLM API key so local-extractive engine is exercised
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    get_settings.cache_clear()

    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    session_factory = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    now = datetime.now(timezone.utc)
    seed_rows = [
        # Positive-leaning Inteligencia Artificial mentions
        Mention(
            id=str(uuid.uuid4()),
            topic="Inteligencia Artificial",
            title="Avance histórico de IA médica acelera diagnósticos clínicos",
            source="El País",
            url="https://example.com/ia-1",
            content_hash=build_content_hash("Inteligencia Artificial", "ia-1", "https://example.com/ia-1"),
            sentiment="positive",
            score=0.86,
            keywords_json=json.dumps(["IA", "diagnósticos", "salud"]),
            published_at=now - timedelta(minutes=2),
            created_at=now - timedelta(minutes=2),
        ),
        Mention(
            id=str(uuid.uuid4()),
            topic="Inteligencia Artificial",
            title="Startups celebran adopción récord de modelos abiertos de IA",
            source="Reuters",
            url="https://example.com/ia-2",
            content_hash=build_content_hash("Inteligencia Artificial", "ia-2", "https://example.com/ia-2"),
            sentiment="positive",
            score=0.64,
            keywords_json=json.dumps(["IA", "modelos", "startups"]),
            published_at=now - timedelta(minutes=10),
            created_at=now - timedelta(minutes=10),
        ),
        Mention(
            id=str(uuid.uuid4()),
            topic="Inteligencia Artificial",
            title="Foro técnico debate nuevas guías de gobernanza para IA",
            source="Reuters",
            url="https://example.com/ia-3",
            content_hash=build_content_hash("Inteligencia Artificial", "ia-3", "https://example.com/ia-3"),
            sentiment="neutral",
            score=0.04,
            keywords_json=json.dumps(["IA", "gobernanza"]),
            published_at=now - timedelta(minutes=20),
            created_at=now - timedelta(minutes=20),
        ),
        # Negative-leaning Criptomonedas mentions
        Mention(
            id=str(uuid.uuid4()),
            topic="Criptomonedas",
            title="Desplome y pánico en criptomonedas tras grave hackeo a exchange",
            source="Bloomberg",
            url="https://example.com/cr-1",
            content_hash=build_content_hash("Criptomonedas", "cr-1", "https://example.com/cr-1"),
            sentiment="negative",
            score=-0.88,
            keywords_json=json.dumps(["criptomonedas", "hackeo", "exchange"]),
            published_at=now - timedelta(minutes=3),
            created_at=now - timedelta(minutes=3),
        ),
        Mention(
            id=str(uuid.uuid4()),
            topic="Criptomonedas",
            title="Reguladores anuncian multas y sanciones contra plataformas cripto",
            source="CNBC",
            url="https://example.com/cr-2",
            content_hash=build_content_hash("Criptomonedas", "cr-2", "https://example.com/cr-2"),
            sentiment="negative",
            score=-0.52,
            keywords_json=json.dumps(["cripto", "sanciones", "multas"]),
            published_at=now - timedelta(minutes=12),
            created_at=now - timedelta(minutes=12),
        ),
    ]

    async with session_factory() as session:
        session.add_all(seed_rows)
        await session.commit()

    async def _override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Briefing for a specific topic (local extractive fallback)
            resp = await client.get(
                "/api/briefing",
                params={"topic": "Inteligencia Artificial", "limit": 30},
            )
            assert resp.status_code == 200
            brief = resp.json()
            assert brief["engine"] == "local-extractive"
            assert brief["topic"] == "Inteligencia Artificial"
            assert brief["sample_size"] == 3
            assert len(brief["headline"]) > 10
            assert len(brief["summary"]) > 20
            assert len(brief["key_drivers"]) == 3
            assert brief["top_impact_mention"]["score"] == pytest.approx(0.86, abs=0.01)
            assert brief["top_impact_mention"]["source"] == "El País"

            # 2. Global briefing (topic=all)
            resp_all = await client.get("/api/briefing", params={"topic": "all", "limit": 30})
            assert resp_all.status_code == 200
            brief_all = resp_all.json()
            assert brief_all["topic"] == "Panorama Global"
            assert brief_all["sample_size"] == 5
            assert brief_all["top_impact_mention"]["score"] == pytest.approx(-0.88, abs=0.01)

            # 3. Compare Tema A vs Tema B
            resp_cmp = await client.get(
                "/api/compare",
                params={
                    "topic_a": "Inteligencia Artificial",
                    "topic_b": "Criptomonedas",
                },
            )
            assert resp_cmp.status_code == 200
            cmp_data = resp_cmp.json()
            assert cmp_data["topic_a"]["topic"] == "Inteligencia Artificial"
            assert cmp_data["topic_a"]["total_mentions"] == 3
            assert cmp_data["topic_b"]["topic"] == "Criptomonedas"
            assert cmp_data["topic_b"]["total_mentions"] == 2
            assert cmp_data["leader"] == "Inteligencia Artificial"
            assert cmp_data["score_delta"] > 1.0
            assert len(cmp_data["timeline"]) >= 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
        get_settings.cache_clear()


def test_adaptive_timeline_produces_18_to_24_points_for_bursty_mentions():
    """Verify adaptive granularity always emits 18-24 chronological points for rich peak rendering."""
    now = datetime.now(timezone.utc)
    burst_rows = []
    # Simulate 60 mentions ingested in two concentrated RSS bursts 24h apart with alternating sentiment
    for i in range(60):
        offset_hours = 24 if i < 30 else 0
        ts = now - timedelta(hours=offset_hours, seconds=(30 - (i % 30)))
        score = 0.72 if (i // 3) % 2 == 0 else -0.68
        sentiment = "positive" if score > 0 else "negative"
        burst_rows.append(
            Mention(
                id=str(uuid.uuid4()),
                topic="Inteligencia Artificial",
                title=f"Noticia de prueba {i}",
                source="Reuters",
                url=f"https://example.com/{i}",
                content_hash=f"hash-{i}",
                sentiment=sentiment,
                score=score,
                keywords_json=json.dumps(["IA"]),
                published_at=ts,
                created_at=ts,
            )
        )

    timeline = _build_timeline(burst_rows)
    assert 18 <= len(timeline) <= 24
    # Must preserve real positive and negative peaks rather than flattening to near-zero
    assert max(p.avg_score for p in timeline) > 0.3
    assert min(p.avg_score for p in timeline) < -0.3

    # Verify aligned comparison timeline also produces 18-24 chronological points
    rows_b = [
        Mention(
            id=str(uuid.uuid4()),
            topic="Criptomonedas",
            title=f"Cripto {i}",
            source="Bloomberg",
            url=f"https://example.com/b/{i}",
            content_hash=f"hash-b-{i}",
            sentiment="negative" if i % 2 == 0 else "positive",
            score=-0.55 if i % 2 == 0 else 0.45,
            keywords_json=json.dumps(["cripto"]),
            published_at=now - timedelta(hours=24 if i < 20 else 0, seconds=i),
            created_at=now - timedelta(hours=24 if i < 20 else 0, seconds=i),
        )
        for i in range(40)
    ]
    compare_timeline = _build_aligned_compare_timeline(
        list(reversed(burst_rows)), list(reversed(rows_b))
    )
    assert 18 <= len(compare_timeline) <= 24
    assert any(p.score_a is not None for p in compare_timeline)
    assert any(p.score_b is not None for p in compare_timeline)


def test_clean_html_summary_and_matched_terms():
    cleaned = clean_html_summary(
        "<p>El sector reporta <b>crecimiento récord</b> tras la nueva inversión global en laboratorios.</p>",
        title="Sector tecnológico acelera",
        source="Reuters",
        topic="Inteligencia Artificial",
    )
    assert "<" not in cleaned
    assert "crecimiento récord" in cleaned

    # Echoed Google News title+source falls back cleanly without HTML
    echoed = clean_html_summary(
        '<a href="https://example.com">Sector tecnológico acelera</a> <font>Reuters</font>',
        title="Sector tecnológico acelera",
        source="Reuters",
        topic="Inteligencia Artificial",
    )
    assert "<" not in echoed
    assert "Reuters" in echoed

    sent = analyze_sentiment_local(
        "Grave crisis y desplome provocan pánico, pero empresas buscan recuperación"
    )
    terms = {t["term"] for t in sent.matched_terms}
    assert "crisis" in terms
    assert "desplome" in terms
    assert any(t["polarity"] == "negative" for t in sent.matched_terms)


@pytest.mark.asyncio
async def test_root_health_endpoint_for_render():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}
