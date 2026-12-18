"""Background worker that polls real Google News RSS feeds in Spanish and English."""

from __future__ import annotations

import asyncio
import calendar
import logging
from datetime import datetime, timezone
from typing import List
from urllib.parse import quote_plus

import feedparser
import httpx
from sqlalchemy import select

from app.config import get_settings
from app.db.database import AsyncSessionLocal
from app.db.models import Topic
from app.services.ingestion import ingest_mention

logger = logging.getLogger(__name__)

GOOGLE_NEWS_RSS_TEMPLATES = (
    # Spanish feed
    "https://news.google.com/rss/search?q={query}&hl=es-419&gl=US&ceid=US:es-419",
    # English feed
    "https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en",
)

REQUEST_HEADERS = {
    "User-Agent": "PulseRadar/1.0 (+https://github.com/pulseradar; RSS sentiment monitor)"
}


def _parse_entry_datetime(entry: dict) -> datetime:
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    if parsed:
        try:
            ts = calendar.timegm(parsed)
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        except Exception:
            pass
    return datetime.now(timezone.utc)


def _extract_source_name(entry: dict) -> str:
    src = entry.get("source")
    if isinstance(src, dict) and src.get("title"):
        return str(src["title"]).strip()
    return "Google News"


class RSSIngestionWorker:
    def __init__(self) -> None:
        self._task: asyncio.Task | None = None
        self._stop_event = asyncio.Event()
        self._topic_locks: dict[str, asyncio.Lock] = {}

    def _get_lock(self, topic: str) -> asyncio.Lock:
        key = topic.lower()
        if key not in self._topic_locks:
            self._topic_locks[key] = asyncio.Lock()
        return self._topic_locks[key]

    async def start(self) -> None:
        if self._task is not None and not self._task.done():
            return
        self._stop_event.clear()
        self._task = asyncio.create_task(self._run_loop(), name="rss-ingestion-worker")
        logger.info("RSS ingestion worker started")

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        logger.info("RSS ingestion worker stopped")

    async def fetch_topic_now(self, topic: str, broadcast: bool = True) -> int:
        """Fetch Spanish and English Google News RSS items for a single topic."""
        settings = get_settings()
        lock = self._get_lock(topic)
        if lock.locked():
            return 0

        ingested = 0
        async with lock:
            encoded = quote_plus(topic)
            urls = [tpl.format(query=encoded) for tpl in GOOGLE_NEWS_RSS_TEMPLATES]

            async with httpx.AsyncClient(
                headers=REQUEST_HEADERS,
                timeout=12.0,
                follow_redirects=True,
            ) as client:
                for feed_url in urls:
                    try:
                        resp = await client.get(feed_url)
                        resp.raise_for_status()
                        parsed = await asyncio.to_thread(feedparser.parse, resp.text)
                        entries: List[dict] = list(parsed.entries or [])[
                            : settings.rss_max_items_per_feed
                        ]
                    except Exception as exc:
                        logger.warning("Failed fetching RSS (%s) for '%s': %s", feed_url, topic, exc)
                        continue

                    async with AsyncSessionLocal() as session:
                        for entry in entries:
                            raw_title = str(entry.get("title") or "").strip()
                            link = str(entry.get("link") or "").strip()
                            raw_summary = str(
                                entry.get("summary") or entry.get("description") or ""
                            ).strip()
                            if not raw_title or not link:
                                continue
                            source_name = _extract_source_name(entry)
                            pub_dt = _parse_entry_datetime(entry)
                            created = await ingest_mention(
                                session,
                                topic=topic,
                                raw_title=raw_title,
                                raw_summary=raw_summary,
                                source=source_name,
                                url=link,
                                published_at=pub_dt,
                                is_simulated=False,
                                broadcast=broadcast,
                            )
                            if created is not None:
                                ingested += 1

        if ingested > 0:
            logger.info("RSS ingested %d new mentions for topic '%s'", ingested, topic)
        return ingested

    async def _poll_all_active_topics(self) -> None:
        async with AsyncSessionLocal() as session:
            result = await session.execute(select(Topic.name).where(Topic.active.is_(True)))
            topics = list(result.scalars().all())

        for topic in topics:
            if self._stop_event.is_set():
                break
            await self.fetch_topic_now(topic, broadcast=True)

    async def _run_loop(self) -> None:
        settings = get_settings()
        # Small startup delay so FastAPI finishes binding before initial network requests
        await asyncio.sleep(1.0)
        while not self._stop_event.is_set():
            try:
                await self._poll_all_active_topics()
            except Exception as exc:  # pragma: no cover
                logger.exception("Error in RSS worker loop: %s", exc)
            try:
                await asyncio.wait_for(
                    self._stop_event.wait(),
                    timeout=settings.rss_poll_interval_seconds,
                )
            except asyncio.TimeoutError:
                continue


rss_worker = RSSIngestionWorker()
