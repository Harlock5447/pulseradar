"""Lightweight bilingual (ES/EN) sentiment analyzer with zero heavy model downloads.

Combines VADER for English with a curated news/finance/tech/sports Spanish lexicon
supporting negation windows, intensifiers, and diminishers. Outputs a normalized
score in [-1.0, 1.0] and a discrete label ('positive', 'neutral', 'negative').
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

from app.schemas import SentimentLabel

try:
    from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

    _VADER = SentimentIntensityAnalyzer()
except Exception:  # pragma: no cover - fallback only if optional package missing
    _VADER = None


@dataclass(frozen=True)
class SentimentResult:
    sentiment: SentimentLabel
    score: float
    language: str
    matched_terms: Tuple[Dict[str, object], ...] = field(default_factory=tuple)


# Curated Spanish polarity lexicon tuned for news, technology, economy, crypto, and sports.
SPANISH_LEXICON: Dict[str, float] = {
    # Positive terms
    "acelera": 0.55,
    "aceleran": 0.55,
    "acierto": 0.65,
    "acuerdo": 0.45,
    "acuerdos": 0.45,
    "adelanto": 0.55,
    "adopcion": 0.50,
    "alza": 0.65,
    "alzas": 0.65,
    "ampliacion": 0.45,
    "apoyo": 0.50,
    "aprobacion": 0.60,
    "aprobado": 0.60,
    "aprueba": 0.55,
    "auge": 0.75,
    "aumento": 0.40,
    "avance": 0.70,
    "avances": 0.70,
    "avanza": 0.55,
    "beneficio": 0.65,
    "beneficios": 0.65,
    "bien": 0.55,
    "boom": 0.75,
    "brilla": 0.75,
    "brillante": 0.80,
    "buen": 0.60,
    "buena": 0.60,
    "buenas": 0.60,
    "bueno": 0.60,
    "buenos": 0.60,
    "campeon": 0.85,
    "campeones": 0.85,
    "celebra": 0.70,
    "celebran": 0.70,
    "confianza": 0.65,
    "conquista": 0.75,
    "consolidacion": 0.50,
    "crece": 0.65,
    "crecen": 0.65,
    "crecimiento": 0.70,
    "desarrollo": 0.50,
    "despega": 0.70,
    "destaca": 0.60,
    "destacado": 0.65,
    "dispara": 0.50,
    "eficiencia": 0.65,
    "eficiente": 0.65,
    "empodera": 0.65,
    "entusiasmo": 0.75,
    "esperanza": 0.65,
    "estabilidad": 0.60,
    "estable": 0.45,
    "estrella": 0.60,
    "excelente": 0.85,
    "exito": 0.85,
    "exitos": 0.85,
    "exitosa": 0.80,
    "exitoso": 0.80,
    "expansion": 0.60,
    "favorable": 0.65,
    "favorables": 0.65,
    "feliz": 0.75,
    "fortalece": 0.65,
    "fortaleza": 0.65,
    "fuerte": 0.45,
    "gana": 0.70,
    "ganador": 0.75,
    "ganancia": 0.70,
    "ganancias": 0.70,
    "ganan": 0.70,
    "golea": 0.75,
    "goleada": 0.75,
    "hazaña": 0.85,
    "hazana": 0.85,
    "hito": 0.75,
    "impulsa": 0.65,
    "impulsan": 0.65,
    "impulso": 0.60,
    "innovacion": 0.75,
    "innovador": 0.75,
    "innovadora": 0.75,
    "inversion": 0.50,
    "inversiones": 0.50,
    "lanza": 0.35,
    "lider": 0.60,
    "lidera": 0.65,
    "liderazgo": 0.65,
    "logra": 0.65,
    "logran": 0.65,
    "logro": 0.75,
    "logros": 0.75,
    "maximo": 0.60,
    "maximos": 0.60,
    "mejor": 0.70,
    "mejora": 0.70,
    "mejoran": 0.70,
    "mejoras": 0.65,
    "mejores": 0.75,
    "milagro": 0.75,
    "oportunidad": 0.60,
    "oportunidades": 0.60,
    "optimismo": 0.75,
    "optimista": 0.70,
    "positivo": 0.70,
    "positiva": 0.70,
    "positivos": 0.70,
    "potencia": 0.55,
    "premio": 0.70,
    "progreso": 0.70,
    "prometedor": 0.70,
    "prometedora": 0.70,
    "rally": 0.70,
    "rebotar": 0.50,
    "rebote": 0.60,
    "record": 0.70,
    "records": 0.70,
    "recupera": 0.65,
    "recuperacion": 0.70,
    "rentabilidad": 0.65,
    "rentable": 0.65,
    "respalda": 0.55,
    "respaldo": 0.55,
    "revolucion": 0.65,
    "revoluciona": 0.75,
    "revolucionaria": 0.75,
    "revolucionario": 0.75,
    "salva": 0.70,
    "seguridad": 0.45,
    "solido": 0.65,
    "solida": 0.65,
    "solucion": 0.55,
    "soluciones": 0.55,
    "sube": 0.55,
    "suben": 0.55,
    "subida": 0.55,
    "supera": 0.65,
    "superan": 0.65,
    "talento": 0.60,
    "titulo": 0.55,
    "transforma": 0.55,
    "triunfa": 0.80,
    "triunfo": 0.85,
    "ventaja": 0.60,
    "victoria": 0.85,
    "victorias": 0.85,
    # Negative terms
    "abandona": -0.55,
    "abuso": -0.80,
    "abusos": -0.80,
    "accidente": -0.75,
    "acusacion": -0.65,
    "acusado": -0.65,
    "acusan": -0.65,
    "advertencia": -0.55,
    "advierte": -0.50,
    "advierten": -0.50,
    "alerta": -0.55,
    "alertan": -0.55,
    "amenaza": -0.75,
    "amenazan": -0.75,
    "amenazas": -0.75,
    "apagon": -0.75,
    "arresto": -0.75,
    "ataque": -0.80,
    "ataques": -0.80,
    "baja": -0.50,
    "bajan": -0.50,
    "bancarrota": -0.90,
    "bloqueo": -0.65,
    "brecha": -0.65,
    "burbuja": -0.60,
    "cae": -0.65,
    "caen": -0.65,
    "caida": -0.70,
    "caidas": -0.70,
    "cancelacion": -0.65,
    "cancelado": -0.65,
    "caos": -0.85,
    "catastrofe": -0.95,
    "ciberataque": -0.85,
    "cierre": -0.55,
    "colapsa": -0.90,
    "colapso": -0.90,
    "conflicto": -0.70,
    "controversia": -0.55,
    "corrupcion": -0.85,
    "crisis": -0.85,
    "critica": -0.55,
    "critican": -0.60,
    "criticas": -0.60,
    "critico": -0.60,
    "culpable": -0.75,
    "daño": -0.75,
    "dano": -0.75,
    "danos": -0.75,
    "debilitamiento": -0.65,
    "decepcion": -0.75,
    "decepciona": -0.75,
    "declive": -0.70,
    "deficit": -0.65,
    "delito": -0.80,
    "demanda": -0.55,
    "demandas": -0.55,
    "denuncia": -0.65,
    "denuncian": -0.65,
    "derrota": -0.80,
    "derrumba": -0.85,
    "derrumbe": -0.85,
    "desaceleracion": -0.65,
    "desastre": -0.90,
    "desastroso": -0.90,
    "desconfianza": -0.75,
    "desempleo": -0.75,
    "desigualdad": -0.65,
    "desinformacion": -0.75,
    "despido": -0.80,
    "despidos": -0.85,
    "desploma": -0.85,
    "desploman": -0.85,
    "desplome": -0.85,
    "destruccion": -0.85,
    "deuda": -0.55,
    "dificil": -0.50,
    "dificultades": -0.60,
    "eliminado": -0.70,
    "eliminacion": -0.65,
    "emergencia": -0.70,
    "empeora": -0.75,
    "enfrenta": -0.45,
    "engaño": -0.80,
    "engano": -0.80,
    "error": -0.65,
    "errores": -0.65,
    "escandalo": -0.85,
    "escasez": -0.70,
    "estafa": -0.90,
    "estafas": -0.90,
    "estancamiento": -0.65,
    "expulsion": -0.70,
    "falla": -0.75,
    "fallas": -0.75,
    "fallo": -0.75,
    "fallos": -0.75,
    "falso": -0.65,
    "filtracion": -0.75,
    "fracasa": -0.85,
    "fracaso": -0.85,
    "fraude": -0.90,
    "freno": -0.55,
    "fuga": -0.65,
    "golpe": -0.60,
    "grave": -0.70,
    "graves": -0.70,
    "guerra": -0.85,
    "hackeo": -0.85,
    "hackeado": -0.85,
    "huelga": -0.60,
    "hunde": -0.80,
    "ilegal": -0.75,
    "incertidumbre": -0.65,
    "incidente": -0.60,
    "incumplimiento": -0.75,
    "inflacion": -0.65,
    "inseguridad": -0.75,
    "inestabilidad": -0.70,
    "investigacion": -0.35,
    "lesion": -0.75,
    "lesionado": -0.75,
    "lesiones": -0.75,
    "mal": -0.65,
    "mala": -0.65,
    "malas": -0.65,
    "malo": -0.65,
    "malos": -0.65,
    "manipulacion": -0.75,
    "miedo": -0.70,
    "minimo": -0.50,
    "minimos": -0.55,
    "multa": -0.70,
    "multan": -0.70,
    "negativo": -0.70,
    "negativa": -0.70,
    "negativos": -0.70,
    "panico": -0.85,
    "paralisis": -0.75,
    "peligro": -0.80,
    "peligroso": -0.80,
    "peor": -0.80,
    "perdida": -0.75,
    "perdidas": -0.80,
    "pierde": -0.70,
    "pierden": -0.70,
    "polemica": -0.55,
    "preocupacion": -0.65,
    "preocupante": -0.70,
    "problema": -0.65,
    "problemas": -0.70,
    "prohibe": -0.65,
    "prohibicion": -0.70,
    "protesta": -0.60,
    "protestas": -0.60,
    "quiebra": -0.90,
    "recesion": -0.85,
    "rechaza": -0.60,
    "rechazo": -0.65,
    "recorte": -0.60,
    "recortes": -0.65,
    "retraso": -0.55,
    "retrasos": -0.60,
    "riesgo": -0.60,
    "riesgos": -0.65,
    "robo": -0.85,
    "sancion": -0.75,
    "sanciones": -0.75,
    "sesgo": -0.60,
    "sesgos": -0.60,
    "suspension": -0.65,
    "temor": -0.70,
    "temores": -0.70,
    "tension": -0.65,
    "tensiones": -0.65,
    "terrible": -0.85,
    "tragedia": -0.90,
    "violacion": -0.85,
    "volatilidad": -0.50,
    "vulnerabilidad": -0.75,
    "vulnerabilidades": -0.75,
}

SPANISH_NEGATIONS = {
    "no",
    "nunca",
    "jamas",
    "sin",
    "tampoco",
    "ningun",
    "ninguna",
    "ninguno",
    "nada",
    "ni",
}

SPANISH_INTENSIFIERS = {
    "muy": 1.30,
    "sumamente": 1.35,
    "extremadamente": 1.40,
    "altamente": 1.30,
    "fuertemente": 1.30,
    "gravemente": 1.35,
    "masivo": 1.25,
    "masiva": 1.25,
    "masivos": 1.25,
    "historico": 1.25,
    "historica": 1.25,
    "brutal": 1.30,
    "drastico": 1.30,
    "drastica": 1.30,
    "gran": 1.20,
    "enorme": 1.25,
    "profunda": 1.25,
    "profundo": 1.25,
    "severa": 1.30,
    "severo": 1.30,
    "fuerte": 1.20,
}

SPANISH_DIMINISHERS = {
    "poco": 0.65,
    "apenas": 0.60,
    "leve": 0.65,
    "ligero": 0.70,
    "ligera": 0.70,
    "levemente": 0.65,
    "ligeramente": 0.70,
    "moderado": 0.75,
    "moderada": 0.75,
    "parcialmente": 0.75,
}

SPANISH_HINT_WORDS = {
    "el", "la", "los", "las", "de", "del", "en", "para", "con", "por", "una",
    "sobre", "que", "como", "mas", "tras", "ante", "segun", "nuevo", "nueva",
    "mercado", "empresas", "gobierno", "mundo",
}

ENGLISH_HINT_WORDS = {
    "the", "and", "for", "with", "from", "that", "this", "over", "after",
    "new", "says", "will", "into", "about", "market", "amid", "as", "its",
}


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")


def _detect_language(text: str) -> str:
    lowered = text.lower()
    has_es_chars = any(ch in lowered for ch in "áéíóúüñ¿¡")
    tokens = re.findall(r"[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]+", lowered)
    plain_tokens = [_strip_accents(tok) for tok in tokens]

    es_hits = sum(1 for tok in plain_tokens if tok in SPANISH_HINT_WORDS or tok in SPANISH_LEXICON)
    en_hits = sum(1 for tok in plain_tokens if tok in ENGLISH_HINT_WORDS)

    if has_es_chars:
        es_hits += 2

    if es_hits > en_hits:
        return "es"
    if en_hits > es_hits:
        return "en"
    return "mixed"


def _score_spanish(text: str) -> Tuple[float, int, List[Dict[str, object]]]:
    tokens = re.findall(r"[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]+", text.lower())
    plain_tokens = [_strip_accents(tok) for tok in tokens]

    total = 0.0
    matched = 0
    matched_terms: List[Dict[str, object]] = []

    for idx, tok in enumerate(plain_tokens):
        base = SPANISH_LEXICON.get(tok)
        if base is None:
            continue

        matched += 1
        weight = 1.0
        negated = False

        # Inspect up to 2 preceding tokens for negation or intensity modifiers
        window_start = max(0, idx - 2)
        for prev in plain_tokens[window_start:idx]:
            if prev in SPANISH_NEGATIONS:
                negated = True
            elif prev in SPANISH_INTENSIFIERS:
                weight *= SPANISH_INTENSIFIERS[prev]
            elif prev in SPANISH_DIMINISHERS:
                weight *= SPANISH_DIMINISHERS[prev]

        # Also check immediate next token for post-nominal intensifier ("caída grave")
        if idx + 1 < len(plain_tokens):
            nxt = plain_tokens[idx + 1]
            if nxt in SPANISH_INTENSIFIERS:
                weight *= 1.15

        val = base * weight
        if negated:
            val *= -0.75

        total += val
        clamped_val = round(max(-1.0, min(1.0, val)), 2)
        if abs(clamped_val) >= 0.05:
            matched_terms.append(
                {
                    "term": f"no {tokens[idx]}" if negated else tokens[idx],
                    "polarity": "positive" if clamped_val > 0 else "negative",
                    "weight": clamped_val,
                }
            )

    if matched == 0:
        return 0.0, 0, []

    # Smooth saturation into [-1.0, 1.0] similar to VADER normalization
    norm = total / math.sqrt(total * total + 2.2)

    # Slight boost for emphatic punctuation
    exclamations = min(text.count("!"), 3)
    if exclamations > 0 and norm != 0:
        norm += math.copysign(0.04 * exclamations, norm)

    return max(-1.0, min(1.0, norm)), matched, matched_terms


def _score_english(text: str) -> Tuple[float, List[Dict[str, object]]]:
    if _VADER is None:
        return 0.0, []
    compound = float(_VADER.polarity_scores(text)["compound"])
    terms: List[Dict[str, object]] = []
    lexicon = getattr(_VADER, "lexicon", {})
    for tok in re.findall(r"[a-zA-Z]+", text.lower()):
        raw_val = lexicon.get(tok)
        if raw_val is None or abs(raw_val) < 0.8:
            continue
        scaled = round(max(-1.0, min(1.0, float(raw_val) / 4.0)), 2)
        if abs(scaled) >= 0.15:
            terms.append(
                {
                    "term": tok,
                    "polarity": "positive" if scaled > 0 else "negative",
                    "weight": scaled,
                }
            )
    return compound, terms


def _merge_matched_terms(
    primary: List[Dict[str, object]],
    secondary: List[Dict[str, object]],
    limit: int = 8,
) -> Tuple[Dict[str, object], ...]:
    merged: Dict[str, Dict[str, object]] = {}
    for entry in primary + secondary:
        key = str(entry["term"]).lower()
        existing = merged.get(key)
        if existing is None or abs(float(entry["weight"])) > abs(float(existing["weight"])):
            merged[key] = entry
    ordered = sorted(
        merged.values(),
        key=lambda item: abs(float(item["weight"])),
        reverse=True,
    )
    return tuple(ordered[:limit])


def classify_score(score: float) -> SentimentLabel:
    if score >= 0.15:
        return "positive"
    if score <= -0.15:
        return "negative"
    return "neutral"


def analyze_sentiment_local(text: str) -> SentimentResult:
    """Analyze sentiment of a Spanish, English, or mixed text locally."""
    if not text or not text.strip():
        return SentimentResult(sentiment="neutral", score=0.0, language="unknown")

    lang = _detect_language(text)
    es_score, es_matches, es_terms = _score_spanish(text)
    en_score, en_terms = _score_english(text)

    if lang == "es":
        if es_matches > 0:
            # Blend subtle English signal if headline contains English terms (e.g. "breakthrough", "crash")
            score = es_score if abs(en_score) < 0.25 else (0.75 * es_score + 0.25 * en_score)
            matched = _merge_matched_terms(es_terms, en_terms if abs(en_score) >= 0.25 else [])
        else:
            score = en_score * 0.85
            matched = _merge_matched_terms(en_terms, es_terms)
    elif lang == "en":
        if abs(en_score) > 0.05:
            score = en_score if es_matches == 0 else (0.75 * en_score + 0.25 * es_score)
            matched = _merge_matched_terms(en_terms, es_terms)
        else:
            score = es_score
            matched = _merge_matched_terms(es_terms, en_terms)
    else:
        if es_matches > 0 and abs(en_score) > 0.05:
            score = 0.5 * es_score + 0.5 * en_score
            matched = _merge_matched_terms(es_terms, en_terms)
        elif es_matches > 0:
            score = es_score
            matched = _merge_matched_terms(es_terms, [])
        else:
            score = en_score
            matched = _merge_matched_terms(en_terms, [])

    clamped = round(max(-1.0, min(1.0, score)), 2)
    return SentimentResult(
        sentiment=classify_score(clamped),
        score=clamped,
        language=lang,
        matched_terms=matched,
    )


def extract_matched_terms_local(text: str) -> List[Dict[str, object]]:
    """Extract explainable sentiment-bearing terms for any text (used for backfill/inspector)."""
    return list(analyze_sentiment_local(text).matched_terms)
