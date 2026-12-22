"""Writing a recommendation and its feedback to Supabase (R9, R10).

Separate from the graph on purpose. A failed write must not lose an answer the
shopper is already reading, so every function here reports failure by returning
None and logging, never by raising into the request path.

The `category` column uses the corpus vocabulary — pants, bra, shirt, general —
not the engine's "bottoms". The translation lives in one place, shared with
retrieval, because having two names for one thing has already cost us a silent
zero-result once.
"""

from __future__ import annotations

from typing import Any

import structlog

from agent.nodes.retrieve import CATEGORY_IN_CORPUS
from agent.schemas import Recommendation
from agent.tools.retrieval import service_client

log = structlog.get_logger(__name__)


def save_recommendation(
    *,
    recommendation: Recommendation,
    request_text: str,
    state: dict[str, Any],
    latency_ms: int,
    model: str,
    user_id: str | None = None,
) -> str | None:
    """Persist one answer. Returns its id, or None if the write failed.

    The id is what feedback is keyed to, so a None here means the shopper will
    not be offered a "did it fit?" prompt — a degraded answer, not a broken one.
    """
    parsed = state.get("request")
    category = parsed.category if parsed else None

    row = {
        "user_id": user_id,
        "request_text": request_text,
        "brand_id": parsed.brand_id if parsed else None,
        "item_name": parsed.item_name if parsed else None,
        "item_url": parsed.item_url if parsed else None,
        "category": CATEGORY_IN_CORPUS.get(category or "", "general"),
        "size": recommendation.size,
        "confidence": recommendation.confidence,
        "alteration_note": recommendation.alteration,
        "reasons": recommendation.reasons,
        "sources": [s.model_dump() for s in recommendation.sources],
        # The whole engine response, so a past answer can be re-examined against
        # a later engine without re-running it.
        "engine_payload": state.get("engine_result"),
        "questions_asked": state.get("questions_asked", 0),
        "latency_ms": latency_ms,
        "model": model,
    }

    try:
        response = service_client().table("recommendations").insert(row).execute()
    except Exception as exc:  # noqa: BLE001 - a logging failure must not lose the answer
        log.error("persistence.recommendation_failed", error=str(exc))
        return None

    rows = response.data or []
    if not rows:
        log.error("persistence.recommendation_no_id")
        return None

    recommendation_id = rows[0]["id"]
    log.info(
        "persistence.recommendation_saved",
        recommendation_id=recommendation_id,
        latency_ms=latency_ms,
    )
    return recommendation_id


def save_feedback(
    *,
    recommendation_id: str,
    outcome: str,
    note: str | None = None,
    user_id: str | None = None,
) -> bool:
    """Record "did it fit?" (R9).

    Upserted on `recommendation_id`, which the schema constrains to one row, so
    a change of mind replaces the verdict rather than adding a second one.
    """
    row = {
        "recommendation_id": recommendation_id,
        "user_id": user_id,
        "outcome": outcome,
        "note": note,
    }
    try:
        service_client().table("fit_feedback").upsert(
            row, on_conflict="recommendation_id"
        ).execute()
    except Exception as exc:  # noqa: BLE001
        log.error("persistence.feedback_failed", error=str(exc))
        return False

    log.info("persistence.feedback_saved", recommendation_id=recommendation_id, outcome=outcome)
    return True
