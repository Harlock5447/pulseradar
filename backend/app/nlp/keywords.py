"""Keyword extraction and trending topics aggregation (bilingual ES/EN)."""

from __future__ import annotations

import re
import unicodedata
from collections import Counter, defaultdict
from typing import Iterable, List, Sequence, Tuple

from app.schemas import KeywordTrend

STOPWORDS_ES = {
    "a", "acerca", "actual", "ademas", "ahora", "al", "algo", "algun", "alguna",
    "algunas", "alguno", "algunos", "ante", "antes", "ano", "anos", "aqui", "asi",
    "aun", "aunque", "bajo", "bien", "cada", "casi", "como", "con", "contra",
    "cual", "cuando", "cuanto", "de", "del", "desde", "despues", "dia", "dias",
    "dice", "dicen", "donde", "dos", "durante", "e", "el", "ella", "ellas", "ello",
    "ellos", "en", "entre", "era", "es", "esa", "esas", "ese", "eso", "esos",
    "esta", "estaba", "estado", "estan", "estar", "estas", "este", "esto", "estos",
    "fue", "fueron", "gran", "ha", "haber", "habia", "hace", "hacen", "hacer",
    "hacia", "han", "hasta", "hay", "hoy", "la", "las", "le", "les", "lo", "los",
    "luego", "mas", "me", "menos", "mes", "meses", "mi", "mientras", "mil", "mismo",
    "muy", "nada", "ni", "no", "nos", "noticia", "noticias", "nueva", "nuevas",
    "nuevo", "nuevos", "nunca", "o", "otra", "otras", "otro", "otros", "para",
    "parte", "pero", "poco", "poder", "podria", "por", "porque", "primera",
    "primero", "puede", "pueden", "que", "quien", "quienes", "se", "sea", "segun",
    "semana", "ser", "sera", "si", "sido", "siempre", "siendo", "sin", "sino",
    "sobre", "solo", "son", "su", "sus", "tambien", "tan", "tanto", "te", "tendria",
    "tener", "tiene", "tienen", "tiempo", "toda", "todas", "todo", "todos", "tras",
    "tres", "tu", "ultimo", "ultima", "ultimas", "ultimos", "un", "una", "unas",
    "uno", "unos", "va", "van", "vez", "video", "y", "ya",
}

STOPWORDS_EN = {
    "a", "about", "after", "all", "also", "amid", "an", "and", "any", "are", "as",
    "at", "back", "be", "because", "been", "before", "being", "between", "big",
    "but", "by", "can", "could", "day", "days", "did", "do", "does", "down",
    "during", "each", "even", "first", "for", "from", "get", "gets", "go", "goes",
    "good", "had", "has", "have", "he", "her", "here", "him", "his", "how", "i",
    "if", "in", "into", "is", "it", "its", "just", "know", "last", "like", "make",
    "makes", "many", "may", "me", "more", "most", "much", "must", "my", "new",
    "news", "next", "no", "not", "now", "of", "off", "on", "one", "only", "or",
    "other", "our", "out", "over", "own", "part", "people", "report", "reports",
    "said", "say", "says", "see", "she", "should", "since", "so", "some", "still",
    "such", "take", "than", "that", "the", "their", "them", "then", "there",
    "these", "they", "this", "those", "through", "time", "to", "today", "top",
    "two", "under", "up", "update", "us", "use", "very", "was", "way", "we",
    "week", "well", "were", "what", "when", "where", "which", "while", "who",
    "why", "will", "with", "without", "world", "would", "year", "years", "you",
    "your",
}

STOPWORDS = STOPWORDS_ES | STOPWORDS_EN

PRESERVED_SHORT_ACRONYMS = {
    "IA", "AI", "ML", "UI", "UX", "VR", "AR", "EV", "5G", "6G",
    "EU", "UE", "US", "UK", "UN", "F1", "GP",
}

PUBLISHER_NOISE = {
    "google", "reuters", "bloomberg", "bbc", "cnn", "forbes", "cnbc", "espn",
    "marca", "as", "infobae", "elpais", "elmundo", "techcrunch", "verge", "wired",
}


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")


def split_title_and_source(raw_title: str, default_source: str = "Google News") -> Tuple[str, str]:
    """Google News RSS titles often end with ' - Publisher Name'. Separate them cleanly."""
    cleaned = re.sub(r"\s+", " ", (raw_title or "").strip())
    if " - " in cleaned:
        parts = cleaned.rsplit(" - ", 1)
        if len(parts[0]) >= 15 and 2 <= len(parts[1]) <= 45:
            return parts[0].strip(), parts[1].strip()
    return cleaned, default_source


def extract_keywords(text: str, topic: str = "", max_keywords: int = 5) -> List[str]:
    """Extract clean, high-signal keywords from a mention headline/text."""
    if not text:
        return []

    clean_title, _ = split_title_and_source(text)
    # Match words including Spanish accented characters and alphanumeric acronyms
    raw_tokens = re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+", clean_title)

    # Filter tokens while preserving display casing for acronyms/proper nouns
    scores: Counter[str] = Counter()
    display_map: dict[str, str] = {}

    for idx, tok in enumerate(raw_tokens):
        upper = tok.upper()
        plain = _strip_accents(tok).lower()

        if plain.isdigit():
            continue

        is_short_acronym = upper in PRESERVED_SHORT_ACRONYMS
        if not is_short_acronym and len(plain) < 3:
            continue
        if plain in STOPWORDS or plain in PUBLISHER_NOISE:
            continue

        key = upper if is_short_acronym else plain

        # Slight boost for acronyms, uppercase proper nouns, and early-title terms
        weight = 1.0
        if is_short_acronym or (tok.isupper() and len(tok) <= 6):
            weight += 0.6
        elif idx > 0 and tok[0].isupper():
            weight += 0.25
        if idx < 4:
            weight += 0.2

        scores[key] += weight
        if key not in display_map:
            if is_short_acronym or (tok.isupper() and len(tok) <= 6):
                display_map[key] = upper
            else:
                display_map[key] = tok.lower() if idx == 0 and not tok.isupper() else tok

    ranked = [display_map[k] for k, _ in scores.most_common(max_keywords)]

    # If the topic itself has a short signature acronym present in title (like IA / AI), keep it
    if not ranked and topic:
        return [topic.strip()[:24]]

    return ranked


def aggregate_trending_keywords(
    mentions: Iterable[Tuple[Sequence[str], float]],
    top_n: int = 10,
) -> List[KeywordTrend]:
    """Aggregate Top-N trending keywords with mention counts and average sentiment score."""
    counts: Counter[str] = Counter()
    score_sums: defaultdict[str, float] = defaultdict(float)
    canonical_display: dict[str, str] = {}

    for keywords, score in mentions:
        seen_in_mention = set()
        for kw in keywords:
            cleaned = kw.strip()
            if not cleaned:
                continue
            norm_key = _strip_accents(cleaned).lower()
            if norm_key in STOPWORDS or norm_key in seen_in_mention:
                continue
            seen_in_mention.add(norm_key)

            counts[norm_key] += 1
            score_sums[norm_key] += score

            # Prefer uppercase acronym or capitalized form for nicer display
            existing = canonical_display.get(norm_key)
            if existing is None or (cleaned.isupper() and not existing.isupper()):
                canonical_display[norm_key] = cleaned

    results: List[KeywordTrend] = []
    for norm_key, count in counts.most_common(top_n):
        avg = round(score_sums[norm_key] / count, 2) if count else 0.0
        results.append(
            KeywordTrend(
                keyword=canonical_display[norm_key],
                count=count,
                avg_score=avg,
            )
        )
    return results
