"""FastAPI entry point for PulseRadar."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

try:
    import truststore

    truststore.inject_into_ssl()
except Exception:
    pass

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.config import get_settings
from app.db.database import init_db
from app.workers.demo_worker import demo_worker
from app.workers.rss_worker import rss_worker
from app.ws.manager import ws_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    await rss_worker.start()
    logger.info("PulseRadar backend ready")
    try:
        yield
    finally:
        await demo_worker.stop()
        await rss_worker.stop()
        logger.info("PulseRadar backend shut down cleanly")


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Real-time sentiment analysis and trend detection engine.",
    lifespan=lifespan,
)

cors_origins = settings.cors_origin_list
allow_all_origins = "*" in cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all_origins else cors_origins,
    allow_origin_regex=None if allow_all_origins else (settings.cors_origin_regex.strip() or None),
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health", tags=["system"])
async def health_check() -> dict:
    """Lightweight health check endpoint for Render and uptime monitors."""
    return {"status": "ok"}


@app.get("/")
async def root() -> dict:
    return {
        "name": "PulseRadar",
        "docs": "/docs",
        "health": "/health",
        "api_health": "/api/health",
        "websocket": "/ws",
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json(
            {
                "type": "connected",
                "data": {
                    "message": "Conectado al stream en tiempo real de PulseRadar",
                    "simulation": demo_worker.status().model_dump(),
                },
            }
        )
        while True:
            # Keep connection alive and handle optional client ping frames
            msg = await websocket.receive_text()
            if msg.strip().lower() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception:
        await ws_manager.disconnect(websocket)
