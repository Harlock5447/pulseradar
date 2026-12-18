"""Demo / Simulation worker injecting realistic live mentions every 2 seconds.

Cycles through balanced, optimistic, and crisis (negative surge) waves so
recruiters can observe live KPI updates, moving charts, trending keywords,
and the >60% negative sentiment visual alert in real time.
"""

from __future__ import annotations

import asyncio
import logging
import random
from datetime import datetime, timezone
from typing import Dict, List, Tuple

from app.config import get_settings
from app.db.database import AsyncSessionLocal
from app.schemas import SimulationStatus
from app.services.ingestion import ensure_topic_exists, ingest_mention
from app.ws.manager import ws_manager

logger = logging.getLogger(__name__)

DEMO_SOURCES = [
    "Reuters Tech",
    "Bloomberg Línea",
    "El País Tecnología",
    "TechCrunch",
    "CNBC Markets",
    "Infobae",
    "Financial Times",
    "Xataka",
    "ESPN Deportes",
    "Google News",
]

# Curated bilingual headlines grouped by polarity for popular default topics
TOPIC_HEADLINES: Dict[str, Dict[str, List[str]]] = {
    "inteligencia artificial": {
        "positive": [
            "Nueva herramienta de IA acelera diagnósticos médicos con precisión histórica",
            "Avance en modelos de IA abierta impulsa innovación y ahorro en startups",
            "Breakthrough AI assistant improves clinical accuracy and saves hospital hours",
            "Inversión récord en inteligencia artificial fortalece crecimiento del sector tecnológico",
            "Empresas reportan gran mejora de eficiencia gracias a agentes de IA generativa",
            "Open-source AI framework wins praise for fast performance and strong safety",
            "Nuevo chip de IA logra liderazgo energético y supera expectativas del mercado",
            "Investigadores celebran logro histórico de IA en descubrimiento de fármacos",
        ],
        "neutral": [
            "Foro internacional analiza próximos estándares técnicos de inteligencia artificial",
            "Universidad publica informe anual sobre adopción de IA en empresas medianas",
            "Tech committee meets to review updated AI reporting guidelines this quarter",
            "Conferencia global reúne a desarrolladores de IA y reguladores en Madrid",
            "Compañía anuncia calendario de actualización para su plataforma de IA empresarial",
        ],
        "negative": [
            "Grave fallo de seguridad en plataforma de IA expone vulnerabilidades críticas",
            "Alarma por ola de desinformación y estafas masivas generadas con IA",
            "Sindicatos denuncian recortes y despidos masivos por automatización con IA",
            "Reguladores advierten graves riesgos, sesgos y multas contra sistemas de IA",
            "Critical data leak and fraud scandal hit major AI cloud provider",
            "Expertos alertan sobre crisis de privacidad y ataques de ciberataque con IA",
            "Demandas por violación de derechos y fuerte rechazo frenan despliegue de IA",
            "Colapso temporal de servidores de IA provoca pérdidas y caos en clientes",
        ],
    },
    "criptomonedas": {
        "positive": [
            "Bitcoin lidera fuerte rally alcista y alcanza nuevo máximo tras adopción institucional",
            "Aprobación de nuevos ETF impulsa confianza y crecimiento récord en criptomonedas",
            "Ethereum upgrade delivers strong efficiency gains and record developer optimism",
            "Bancos globales celebran alianza para pagos rápidos con activos digitales",
            "Recuperación sólida en el mercado cripto dispara ganancias de inversores",
        ],
        "neutral": [
            "Comisión financiera publica guía técnica sobre custodia de criptomonedas",
            "Exchange anuncia mantenimiento programado de red durante el fin de semana",
            "Analistas revisan volumen trimestral de stablecoins en mercados emergentes",
        ],
        "negative": [
            "Criptomonedas sufren desplome brutal y pánico tras grave hackeo a exchange",
            "Alerta por estafa masiva y fraude millonario en protocolo DeFi",
            "Reguladores imponen sanciones graves y multas por incumplimiento cripto",
            "Crypto market crash sparks severe losses and panic across digital exchanges",
            "Quiebra de fondo cripto desata crisis de desconfianza y fuertes caídas",
            "Vulnerabilidad crítica permite robo millonario y hunde cotización de tokens",
        ],
    },
    "economía": {
        "positive": [
            "Crecimiento económico supera previsiones con inversión récord y creación de empleo",
            "Estabilidad en precios impulsa optimismo y fuerte recuperación industrial",
            "Global markets rally on strong earnings growth and renewed investor confidence",
            "Acuerdo comercial fortalece exportaciones y mejora perspectivas fiscales",
        ],
        "neutral": [
            "Banco central publica minuta de reunión monetaria correspondiente al trimestre",
            "Ministerio presenta calendario oficial de indicadores macroeconómicos",
            "Economists review quarterly trade balance and manufacturing index figures",
        ],
        "negative": [
            "Temor a recesión y alta inflación golpean mercados con fuertes pérdidas",
            "Desplome industrial y aumento del desempleo desatan crisis y gran incertidumbre",
            "Severe inflation and debt crisis trigger recession fears and sharp market drop",
            "Recortes severos y caída del consumo agravan el déficit y la inestabilidad",
            "Analistas advierten estancamiento grave y colapso en confianza empresarial",
        ],
    },
    "fútbol": {
        "positive": [
            "Victoria histórica y brillante goleada impulsan al equipo líder hacia el título",
            "Joven estrella brilla con hazaña memorable y celebra triunfo ante su afición",
            "Champions triumph sparks huge celebration after brilliant tactical victory",
            "Recuperación récord del delantero devuelve optimismo y confianza al vestuario",
        ],
        "neutral": [
            "Federación confirma horarios y sedes oficiales para la próxima jornada de liga",
            "Cuerpo técnico publica lista de convocados antes del entrenamiento matutino",
            "Club presents official match calendar for the upcoming tournament phase",
        ],
        "negative": [
            "Grave lesión de figura clave y dura derrota desatan crisis en el club",
            "Polémica arbitral, expulsión y fuerte rechazo marcan desastroso tropiezo",
            "Scandal and severe injury blow deepen club crisis after bitter defeat",
            "Afición expresa gran decepción y críticas tras eliminación y pésima racha",
            "Sanción disciplinaria y caos directivo agravan los problemas del plantel",
        ],
    },
}


def _build_dynamic_headline(topic: str, polarity: str, seq: int) -> Tuple[str, str]:
    """Generate a realistic headline for any user-specified topic."""
    key = topic.strip().lower()
    pool = TOPIC_HEADLINES.get(key)

    if pool and pool.get(polarity):
        base = random.choice(pool[polarity])
    else:
        if polarity == "positive":
            templates = [
                f"Fuerte avance en {topic} impulsa crecimiento récord y optimismo en el sector",
                f"Innovación destacada en {topic} logra éxito histórico y confianza global",
                f"Strong breakthrough in {topic} drives major growth and market optimism",
                f"Nueva alianza acelera adopción y mejora resultados clave en {topic}",
            ]
        elif polarity == "negative":
            templates = [
                f"Grave crisis y fuerte caída desatan alarma e incertidumbre en {topic}",
                f"Fallo crítico y denuncias por fraude golpean duramente a {topic}",
                f"Severe risk and major losses trigger panic and backlash around {topic}",
                f"Expertos advierten problemas graves, pérdidas y retrasos en {topic}",
            ]
        else:
            templates = [
                f"Informe sectorial revisa cifras recientes y calendario oficial de {topic}",
                f"Comité técnico analiza actualización de estándares vinculados a {topic}",
                f"Industry brief summarizes quarterly figures and updates on {topic}",
            ]
        base = random.choice(templates)

    # Append subtle edition marker on high sequence counts to guarantee uniqueness across long demos
    suffixes = ["", " [En vivo]", " (Reporte flash)", " — Actualización", ""]
    tag = suffixes[seq % len(suffixes)]
    title = f"{base}{tag}" if seq % 3 == 0 else f"{base} #{seq}"
    source = random.choice(DEMO_SOURCES)
    return title, source


def _build_demo_summary(topic: str, polarity: str, source: str, title: str) -> str:
    if polarity == "positive":
        return (
            f"Reporte de demostración atribuido a {source} sobre «{topic}». "
            f"Analistas destacan el impulso positivo reflejado en «{title}», con señales de adopción y optimismo en el monitoreo reciente."
        )
    if polarity == "negative":
        return (
            f"Alerta de demostración atribuida a {source} sobre «{topic}». "
            f"El reporte detalla factores de presión y riesgo asociados a «{title}», incrementando la volatilidad negativa en la ventana activa."
        )
    return (
        f"Nota informativa de demostración atribuida a {source} sobre «{topic}». "
        f"La cobertura recoge actualizaciones técnicas y de contexto en torno a «{title}» sin sesgo marcado de polaridad."
    )


class DemoSimulationWorker:
    def __init__(self) -> None:
        self._task: asyncio.Task | None = None
        self._enabled = False
        self._topic = "Inteligencia Artificial"
        self._injected_count = 0
        self._seq = 0

    def status(self) -> SimulationStatus:
        settings = get_settings()
        return SimulationStatus(
            enabled=self._enabled,
            topic=self._topic,
            interval_seconds=settings.simulation_interval_seconds,
            injected_count=self._injected_count,
        )

    async def set_state(
        self,
        enabled: bool | None = None,
        topic: str | None = None,
    ) -> SimulationStatus:
        if topic and topic.strip():
            self._topic = topic.strip()

        target_enabled = (not self._enabled) if enabled is None else enabled

        if target_enabled and not self._enabled:
            self._enabled = True
            self._task = asyncio.create_task(self._run_loop(), name="demo-simulation-worker")
            logger.info("Demo simulation started for topic '%s'", self._topic)
        elif not target_enabled and self._enabled:
            await self.stop()

        current = self.status()
        await ws_manager.broadcast(
            {
                "type": "simulation_status",
                "data": current.model_dump(),
            }
        )
        return current

    async def stop(self) -> None:
        self._enabled = False
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        logger.info("Demo simulation stopped")

    def _choose_polarity_for_wave(self, step: int) -> str:
        """Cycle through realistic waves so alerts (>60% negative) can be observed live."""
        phase = step % 28
        if phase < 8:
            # Optimistic / healthy wave
            return random.choices(["positive", "neutral", "negative"], weights=[60, 25, 15])[0]
        if phase < 20:
            # Negative surge wave to demonstrate the >60% critical alert in live demos
            return random.choices(["negative", "neutral", "positive"], weights=[80, 12, 8])[0]
        # Recovery wave
        return random.choices(["positive", "neutral", "negative"], weights=[65, 25, 10])[0]

    async def _run_loop(self) -> None:
        settings = get_settings()
        while self._enabled:
            try:
                self._seq += 1
                polarity = self._choose_polarity_for_wave(self._seq)
                title, source = _build_dynamic_headline(self._topic, polarity, self._seq)
                demo_summary = _build_demo_summary(self._topic, polarity, source, title)
                slug = self._topic.lower().replace(" ", "-")
                url = f"https://pulseradar.demo/live/{slug}/{self._seq}"

                async with AsyncSessionLocal() as session:
                    await ensure_topic_exists(session, self._topic)
                    created = await ingest_mention(
                        session,
                        topic=self._topic,
                        raw_title=title,
                        raw_summary=demo_summary,
                        source=source,
                        url=url,
                        published_at=datetime.now(timezone.utc),
                        is_simulated=True,
                        broadcast=True,
                    )
                    if created is not None:
                        self._injected_count += 1
            except asyncio.CancelledError:
                break
            except Exception as exc:  # pragma: no cover
                logger.exception("Error in demo simulation loop: %s", exc)

            await asyncio.sleep(settings.simulation_interval_seconds)


demo_worker = DemoSimulationWorker()
