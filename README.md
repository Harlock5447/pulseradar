# PulseRadar

**Consola Full-Stack de Análisis de Sentimiento, Detección de Tendencias y Telemetría de Noticias en Tiempo Real**

[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-WebSockets-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Obsidian_Hardware-FF5C1A?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Render + Vercel](https://img.shields.io/badge/Deploy-Render_%2B_Vercel-09090B?logo=vercel&logoColor=white)](#despliegue-en-producción-render--vercel)

---

## Demo en vivo

- **Aplicación Web (Vercel):** `https://TU-PROYECTO.vercel.app` *(reemplaza con tu URL pública de Vercel)*
- **API & Swagger UI (Render):** `https://pulseradar-api.onrender.com/docs`
- **Health Check:** `https://pulseradar-api.onrender.com/health`

> **Nota sobre el plan gratuito de Render:** si la API lleva más de 15 minutos inactiva, la primera carga puede tardar ~20–40 segundos mientras despierta la instancia (*cold start*). El frontend muestra automáticamente un aviso discreto (`"Conectando con el servidor…"`) y reintenta la conexión sin recargar la página.

---

## ¿Qué es PulseRadar?

**PulseRadar** es una aplicación full-stack diseñada para monitorear noticias y conversaciones sobre cualquier tema o palabra clave (*Inteligencia Artificial*, *Criptomonedas*, *Economía*, *Fútbol*, etc.) en tiempo real.

Ingiere feeds reales de **Google News RSS** en español e inglés, evalúa la polaridad de cada publicación con un motor NLP bilingüe local (con soporte opcional para LLM por variable de entorno), detecta picos de negatividad (`> 60%` en la ventana reciente) y transmite cada evento en vivo hacia un dashboard horizontal de estética **Obsidian Hardware** vía **WebSockets**.

---

## Funcionalidades Principales

- **Radar de Polaridad (`RADAR // POLARIDAD`):** medidor semicircular SVG de alta precisión (`-1.0` a `+1.0`) con marcas graduadas, aguja animada y 5 estados reactivos que cambian de texto y color según el score real (`CRÍTICO`, `NEGATIVO`, `ESTABLE`, `POSITIVO`, `MUY POSITIVO`).
- **Serie Temporal en picos angulares:** gráfico de telemetría financiera con trazos `linear`, línea de referencia en `0.0` y **granularidad temporal adaptativa** (18 a 24 intervalos cronológicos) que conserva picos ascendentes y descendentes reales tanto con RSS como con eventos en vivo.
- **Briefing Ejecutivo en 1 clic:** sintetiza el estado actual del tema activo en un panel desplegable con titular, resumen, 3 factores clave, mención de mayor impacto y botón de copia al portapapeles. Incluye motor extractivo local en español sin API key y soporte opcional para LLM.
- **Modo Comparativo (`CH-A` vs `CH-B`):** enfrenta dos temas monitoreados lado a lado en el núcleo de telemetría, en un osciloscopio dual con series alineadas (`#FF5C1A` vs `#22C55E`) y en distribución de sentimientos agrupada.
- **Inspector de publicaciones (Drawer):** al hacer clic en cualquier tarjeta del feed se abre un panel lateral con la cabecera del medio/canal, badge de origen (`FUENTE RSS EN VIVO` o `SIMULACIÓN DEMO`), extracto limpio sin HTML, análisis NLP con barra `[-1.0 .. +1.0]`, términos exactos que influyeron en el puntaje, `#keywords` clicables y acceso directo al enlace original.
- **Cinta de Señal en Vivo (`LIVE SIGNAL`) y Top 10 Trending Topics:** ticker superior pausable en tiempo real y ranking interactivo con barras segmentadas tipo vúmetro LED para filtrar el feed al instante.
- **Modo Simulación / Demo:** interruptor físico en el header que inyecta menciones realistas cada 2 segundos (alternando fases positivas y oleadas de crisis) para demostrar en vivo gráficos, alertas y WebSockets en cualquier entrevista o evaluación.

---

## Arquitectura del Sistema

```mermaid
flowchart LR
    subgraph Fuentes["Ingesta de Señales"]
        RSS["Google News RSS (ES / EN)"]
        DEMO["Modo Simulación / Demo (2s)"]
    end

    subgraph Backend["Backend en Render — FastAPI + AsyncIO"]
        WRK["Background Workers (Lifespan)"]
        PIPE["Pipeline: Deduplicación SHA-256 + Limpieza HTML"]
        NLP["Motor NLP Bilingüe ES/EN (VADER + Lexicón ES) / LLM Opcional"]
        ANA["Agregador: Serie Adaptativa (18–24 pts), Briefing y Comparador"]
        ALRT["Detector de Alertas (>60% Negativo)"]
        DB[("SQLite (SQLAlchemy 2.0 + aiosqlite)")]
        API["REST API (/health, /api/*)"]
        WS["WebSocket Hub (/ws)"]
    end

    subgraph Frontend["Frontend en Vercel — React + Vite + TS + Tailwind"]
        CFG["Config Centralizada (VITE_API_URL / Auto WSS)"]
        HOOK["usePulseRadar (Cold-Start Retry + WS Reconnect)"]
        UI["Dashboard Obsidian Hardware (Radar SVG, Picos Recharts, Drawer)"]
    end

    RSS --> WRK
    DEMO --> WRK
    WRK --> PIPE
    PIPE --> NLP
    NLP --> DB
    DB --> ANA
    PIPE --> ALRT
    ALRT --> WS
    ANA --> API
    API --> CFG
    WS --> CFG
    CFG --> HOOK
    HOOK --> UI
```

---

## Contrato JSON de Menciones (REST y WebSocket)

```json
{
  "id": "uuid-v4",
  "topic": "Inteligencia Artificial",
  "title": "Nueva herramienta de IA acelera diagnósticos médicos",
  "summary": "Publicación indexada desde El País en el canal «Inteligencia Artificial»...",
  "source": "El País",
  "url": "https://ejemplo.com/noticia",
  "sentiment": "positive",
  "score": 0.78,
  "keywords": ["IA", "diagnósticos", "salud"],
  "matched_terms": [
    { "term": "acelera", "polarity": "positive", "weight": 0.55 }
  ],
  "is_simulated": false,
  "published_at": "2026-12-16T17:30:00Z"
}
```

---

## Estructura del Proyecto

```text
pulseradar/
├── README.md
├── render.yaml                          # Blueprint de despliegue gratuito para Render
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                      # FastAPI, CORS dinámico, GET /health y WS /ws
│   │   ├── config.py                    # Variables de entorno (pydantic-settings)
│   │   ├── schemas.py                   # Contratos Pydantic (Mention, Briefing, Compare)
│   │   ├── api/routes.py                # REST API (/api/topics, /mentions, /analytics, /briefing, /compare)
│   │   ├── db/
│   │   │   ├── database.py              # SQLite async + migraciones ligeras automáticas
│   │   │   └── models.py                # Tablas Topic y Mention
│   │   ├── nlp/
│   │   │   ├── sentiment.py             # Motor ES/EN local + extracción de matched_terms
│   │   │   ├── keywords.py              # Extracción de keywords y Top 10 Trending Topics
│   │   │   ├── alerts.py                # Alerta crítica >60% negativo y picos
│   │   │   └── llm_provider.py          # Integración opcional con API compatible OpenAI
│   │   ├── services/
│   │   │   ├── analytics.py             # Serie adaptativa (18–24 pts), KPIs y comparación A×B
│   │   │   ├── briefing.py              # Generador de Briefing Ejecutivo (local / LLM)
│   │   │   └── ingestion.py             # Deduplicación SHA-256, limpieza HTML y broadcast WS
│   │   ├── workers/
│   │   │   ├── rss_worker.py            # Polling asíncrono de Google News RSS (ES/EN)
│   │   │   └── demo_worker.py           # Inyector de menciones de prueba cada 2s
│   │   └── ws/manager.py                # Gestor de clientes WebSocket
│   └── tests/
│       └── test_pulseradar.py           # Suite automatizada pytest (13 pruebas)
└── frontend/
    ├── .env.example
    ├── vercel.json                      # Configuración SPA para Vercel
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── config/env.ts                # Resolución centralizada VITE_API_URL + auto WS/WSS
        ├── services/api.ts              # Cliente REST tipado
        ├── hooks/usePulseRadar.ts       # Estado en vivo, cold-start retry y WS reconnect
        ├── types/index.ts
        └── components/
            ├── LiveTicker.tsx           # Cinta superior LIVE SIGNAL
            ├── Header.tsx               # Controles táctiles e interruptor físico DEMO
            ├── TopicBar.tsx             # Rail de canales / selector CH-A vs CH-B
            ├── SentimentGauge.tsx       # Medidor semicircular SVG reactivo (5 rangos)
            ├── KpiCards.tsx             # Núcleo de telemetría + matriz segmentada
            ├── SentimentTimeline.tsx    # Serie temporal en picos angulares (normal y A×B)
            ├── SentimentDistribution.tsx
            ├── BriefingPanel.tsx        # Panel desplegable de Briefing Ejecutivo
            ├── TrendingKeywords.tsx     # Top 10 con barras segmentadas tipo vúmetro LED
            ├── LiveFeed.tsx             # Flujo en vivo con filtros y barra de polaridad
            ├── MentionDrawer.tsx        # Inspector deslizable de publicaciones
            └── AlertBanner.tsx
```

---

## Ejecución Local

### Requisitos previos
- **Python 3.11+** (recomendado 3.12)
- **Node.js 18+** y **npm**

### 1. Backend (`/backend`)

```bash
cd backend

# Crear y activar entorno virtual
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

# Instalar dependencias
pip install -r requirements.txt

# Opcional: copiar variables de entorno (funciona sin crear .env)
cp .env.example .env

# Iniciar servidor FastAPI
uvicorn app.main:app --reload --port 8000
```

- Healthcheck: `http://localhost:8000/health`
- Swagger UI: `http://localhost:8000/docs`
- WebSocket: `ws://localhost:8000/ws`

### 2. Frontend (`/frontend`)

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173`. Por defecto apunta automáticamente a `http://localhost:8000` y `ws://localhost:8000/ws`.

---

## Despliegue en Producción (Render + Vercel)

### 1. Desplegar Backend en Render (Plan Gratuito)
1. Sube el repositorio a GitHub.
2. En [Render](https://render.com/), elige **New → Blueprint** y selecciona tu repositorio: Render leerá automáticamente [`render.yaml`](./render.yaml) (`rootDir: backend`, Python 3.12, `healthCheckPath: /health` y `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
3. Cuando termine el despliegue, copia la URL pública de tu API (por ejemplo, `https://pulseradar-api.onrender.com`).

### 2. Desplegar Frontend en Vercel (Plan Gratuito)
1. En [Vercel](https://vercel.com/), importa el mismo repositorio.
2. Configura **Root Directory** como `frontend` (Framework Preset: **Vite**).
3. Agrega la variable de entorno:
   ```env
   VITE_API_URL=https://pulseradar-api.onrender.com
   ```
   *(No necesitas configurar `VITE_WS_URL`: el frontend la deriva automáticamente como `wss://pulseradar-api.onrender.com/ws`.)*
4. Despliega y, si usas un dominio personalizado, añádelo a `CORS_ORIGINS` en Render (los subdominios `*.vercel.app` ya quedan habilitados por `CORS_ORIGIN_REGEX`).

---

## Pruebas y Verificación

```bash
# Pruebas unitarias y de API en Backend
cd backend
python -m pytest -v

# Verificación de TypeScript y build de producción en Frontend
cd frontend
npm run build
```

---

## Integración Opcional con API de LLM

Por defecto, PulseRadar funciona **100% en local y gratis** (`NLP_PROVIDER=local`). Para delegar tanto el análisis de sentimiento como el Briefing Ejecutivo a un modelo LLM compatible con OpenAI (OpenAI, OpenRouter, Groq, Ollama):

```env
NLP_PROVIDER=openai
LLM_API_KEY=tu-api-key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

Si no hay API key o el proveedor externo falla, el motor recurre automáticamente al analizador y generador extractivo local.
