"""Anomaly & negative-sentiment surge alert detector for PulseRadar."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Sequence, Tuple

from app.schemas import AlertStatus


def evaluate_alerts(
    recent_mentions: Sequence[Tuple[str, float, datetime]],
    window_size: int = 20,
    negative_threshold: float = 0.60,
) -> AlertStatus:
    """Evaluate recent mentions ordered newest-first as (sentiment, score, created_at).

    Triggers:
    - CRITICAL: negative sentiment exceeds `negative_threshold` (default > 60%)
      in the recent sliding window (requires >= 5 mentions to avoid single-item noise).
    - WARNING: sudden volume spike OR elevated negative surge (>= 45% negative
      with sharp drop in average sentiment).
    """
    total = len(recent_mentions)
    if total == 0:
        return AlertStatus(
            level="normal",
            active=False,
            title="Esperando datos",
            message="Aún no hay menciones suficientes para evaluar tendencias.",
            negative_ratio=0.0,
            window_size=0,
            spike_detected=False,
            threshold=negative_threshold,
        )

    window = list(recent_mentions[:window_size])
    w_len = len(window)
    neg_count = sum(1 for sentiment, _, _ in window if sentiment == "negative")
    neg_ratio = round(neg_count / w_len, 4)
    neg_pct = round(neg_ratio * 100, 1)

    # Detect sudden volume spike: compare last 5 minutes vs preceding 25 minutes
    now = datetime.now(timezone.utc)
    recent_5m = 0
    prev_25m = 0
    for _, _, ts in recent_mentions:
        ts_utc = ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
        delta = now - ts_utc
        if delta <= timedelta(minutes=5):
            recent_5m += 1
        elif delta <= timedelta(minutes=30):
            prev_25m += 1

    baseline_per_5m = max(prev_25m / 5.0, 1.5)
    spike_detected = recent_5m >= 8 and (recent_5m / baseline_per_5m) >= 2.2

    # Critical alert: > 60% negative in recent window
    if w_len >= 5 and neg_ratio > negative_threshold:
        extra = " Además se detectó un pico acelerado de menciones." if spike_detected else ""
        return AlertStatus(
            level="critical",
            active=True,
            title=f"Alerta Crítica: {neg_pct}% de sentimiento negativo",
            message=(
                f"El sentimiento negativo superó el umbral del {int(negative_threshold * 100)}% "
                f"({neg_count} de las últimas {w_len} menciones).{extra}"
            ),
            negative_ratio=neg_ratio,
            window_size=w_len,
            spike_detected=spike_detected,
            threshold=negative_threshold,
        )

    # Warning alert: sharp negative shift or sudden mention spike
    recent_avg = sum(score for _, score, _ in window) / w_len
    older = list(recent_mentions[window_size : window_size * 2])
    older_avg = (sum(score for _, score, _ in older) / len(older)) if len(older) >= 5 else None
    sharp_drop = older_avg is not None and (older_avg - recent_avg) >= 0.30

    if spike_detected or (w_len >= 5 and (neg_ratio >= 0.45 or sharp_drop)):
        reasons = []
        if neg_ratio >= 0.45:
            reasons.append(f"negatividad elevada ({neg_pct}% en la ventana reciente)")
        if sharp_drop:
            reasons.append("caída brusca en el índice de sentimiento")
        if spike_detected:
            reasons.append(f"pico de actividad ({recent_5m} menciones en los últimos 5 min)")
        return AlertStatus(
            level="warning",
            active=True,
            title="Atención: Cambio brusco detectado",
            message="Se detectó " + " y ".join(reasons) + ".",
            negative_ratio=neg_ratio,
            window_size=w_len,
            spike_detected=spike_detected,
            threshold=negative_threshold,
        )

    return AlertStatus(
        level="normal",
        active=False,
        title="Sentimiento estable",
        message=(
            f"Negatividad controlada en {neg_pct}% sobre las últimas {w_len} menciones "
            f"(umbral de alerta: >{int(negative_threshold * 100)}%)."
        ),
        negative_ratio=neg_ratio,
        window_size=w_len,
        spike_detected=False,
        threshold=negative_threshold,
    )
