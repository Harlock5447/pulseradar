"""Unified NLP analysis facade with optional OpenAI-compatible LLM integration.

Defaults to the fast local bilingual engine (VADER + Spanish lexicon). If
NLP_PROVIDER=openai and LLM_API_KEY is configured in .env, delegates analysis
to the configured LLM endpoint with automatic graceful fallback to local NLP.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from typing import Dict, List

import httpx

from app.config import get_settings
from app.nlp.keywords import extract_keywords
from app.nlp.sentiment import analyze_sentiment_local, classify_score
from app.schemas import SentimentLabel

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class NLPAnalysis:
    sentiment: SentimentLabel
    score: float
    keywords: List[str]
    provider: str
    matched_terms: List[Dict[str, object]] = field(default_factory=list)


async def _analyze_with_llm(text: str, topic: str) -> NLPAnalysis | None:
    settings = get_settings()
    if not settings.llm_api_key:
        return None

    url = settings.llm_base_url.rstrip("/") + "/chat/completions"
    prompt = (
        "Analyze the sentiment and extract up to 4 concise keywords from the following "
        f"news headline about '{topic}'. Respond ONLY with a valid JSON object matching:\n"
        '{"score": <float between -1.0 and 1.0>, "sentiment": "positive"|"neutral"|"negative", '
        '"keywords": ["kw1", "kw2"]}\n\n'
        f"Headline: {text}"
    )

    payload = {
        "model": settings.llm_model,
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "system",
                "content": "You are a precise bilingual (Spanish/English) financial and news sentiment analyzer.",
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
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()
            raw_content = data["choices"][0]["message"]["content"]
            parsed = json.loads(raw_content)

            score = round(max(-1.0, min(1.0, float(parsed.get("score", 0.0)))), 2)
            raw_sentiment = parsed.get("sentiment")
            sentiment: SentimentLabel = (
                raw_sentiment
                if raw_sentiment in ("positive", "neutral", "negative")
                else classify_score(score)
            )
            raw_keywords = parsed.get("keywords", [])
            keywords = [str(k).strip() for k in raw_keywords if str(k).strip()][:5]
            if not keywords:
                keywords = extract_keywords(text, topic=topic)

            local_hints = analyze_sentiment_local(text)
            return NLPAnalysis(
                sentiment=sentiment,
                score=score,
                keywords=keywords,
                provider=f"llm:{settings.llm_model}",
                matched_terms=list(local_hints.matched_terms),
            )
    except Exception as exc:  # pragma: no cover - external network fallback
        logger.warning("LLM NLP analysis failed, falling back to local NLP: %s", exc)
        return None


async def analyze_mention_text(text: str, topic: str = "") -> NLPAnalysis:
    """Run sentiment and keyword analysis via configured provider with local fallback."""
    settings = get_settings()

    if settings.nlp_provider.lower() == "openai" and settings.llm_api_key:
        llm_result = await _analyze_with_llm(text, topic=topic)
        if llm_result is not None:
            return llm_result

    local_sent = analyze_sentiment_local(text)
    keywords = extract_keywords(text, topic=topic)
    return NLPAnalysis(
        sentiment=local_sent.sentiment,
        score=local_sent.score,
        keywords=keywords,
        provider="local",
        matched_terms=list(local_sent.matched_terms),
    )
