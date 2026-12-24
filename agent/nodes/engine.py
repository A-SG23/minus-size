"""R2: the engine node. The sizing engine always runs first.

It calls the TypeScript engine as a typed tool and changes none of its maths.
Everything downstream reads from what it records: `ranked_sizes` is the closed
list the model may choose from, and `hem_in` is the alteration, computed by the
engine rather than written by the model.
"""

from __future__ import annotations

import structlog

from agent.sizing import match_label
from agent.state import AgentState
from agent.tools.engine import (
    EngineError,
    Measurements,
    UnknownBrandError,
    WaistUnitError,
    call_engine,
)

log = structlog.get_logger(__name__)

#: Two sizes are "close" when the engine's own fit scores sit within this of each
#: other — near enough that the maths does not separate them, which is R3's
#: trigger for going to the fit notes.
#:
#: The engine scores on 0-100 (src/engine/bottoms.ts starts at 100 and subtracts
#: penalties), so this is 3 points, not 3%. Observed spreads in the fixture are
#: 100/100/97 for bras and 90/90/89/87 for bottoms, which is the scale this has
#: to discriminate on.
CLOSE_CALL_MARGIN = 3.0


def _category_for_engine(category: str | None) -> str:
    """The engine takes 'bra', 'bottoms' or 'both'. A shirt has no chart yet."""
    if category in ("bra", "bottoms", "both"):
        return category
    return "both"


def _matches(result: dict, category: str | None) -> list[dict]:
    if category == "bra":
        return (result.get("bras") or {}).get("matches") or []
    if category == "bottoms":
        return (result.get("bottoms") or {}).get("matches") or []
    bras = (result.get("bras") or {}).get("matches") or []
    bottoms = (result.get("bottoms") or {}).get("matches") or []
    return bras + bottoms


def _is_close_call(matches: list[dict]) -> bool:
    """True when the top two distinct sizes cannot be separated on score alone.

    Distinct matters. Unfiltered by brand, the ranking often has the same label
    twice — two brands whose size 0 both fit — and that is not an ambiguity: a
    shopper choosing between two 0s has nothing to choose. Only a close call
    between *different* labels is worth spending a retrieval on.
    """
    best_by_label: dict[str, float] = {}
    for match in matches:
        label = (match.get("size") or {}).get("label")
        score = match.get("score")
        if not label or not isinstance(score, (int, float)):
            continue
        if score > best_by_label.get(label, float("-inf")):
            best_by_label[label] = float(score)

    top = sorted(best_by_label.values(), reverse=True)[:2]
    if len(top) < 2:
        return False
    return abs(top[0] - top[1]) <= CLOSE_CALL_MARGIN


async def engine_node(state: AgentState) -> dict:
    """Run the engine and record its ranking, hem and close-call verdict."""
    request = state.get("request")
    measurements = state.get("measurements")

    if not measurements:
        return {"engine_error": "no measurements", "ranked_sizes": []}

    # A brand we cannot match must not be answered from everyone else's charts.
    # Calling the engine with brandId=None ranks every brand it knows, which
    # looks like a ranking for the brand that was asked about and is not one.
    # The PRD's risk table names guessing from a similar brand as the first
    # failure to avoid, and this is exactly how it would happen.
    if request and request.unknown_brand:
        log.info("engine.skipped_unknown_brand", brand_name=request.brand_name)
        return {
            "engine_error": f"no size chart for {request.brand_name or 'that brand'}",
            "ranked_sizes": [],
            "engine_result": None,
        }

    brand_id = request.brand_id if request else None
    category = request.category if request else None

    try:
        result = await call_engine(
            Measurements(**measurements),
            brand_id=brand_id,
            category=_category_for_engine(category),  # type: ignore[arg-type]
            style_name=request.style_name if request else None,
        )
    except UnknownBrandError as exc:
        # Reported, not guessed around. The agent says it has no chart for this
        # brand rather than answering from a similar one.
        log.info("engine.unknown_brand", brand_id=brand_id)
        return {"engine_error": str(exc), "ranked_sizes": []}
    except WaistUnitError as exc:
        # Carries a code, so the ask node can put one targeted question rather
        # than reflecting a validator message at the shopper.
        log.info("engine.waist_unclear", code=getattr(exc, "code", None))
        return {"engine_error": str(exc), "ranked_sizes": []}
    except EngineError as exc:
        log.warning("engine.failed", error=str(exc))
        return {"engine_error": str(exc), "ranked_sizes": []}

    payload = result.model_dump()
    matches = _matches(payload, category)
    # The label on the tag, not the engine's grading label: where the engine's
    # inseam pick is Aeropostale's short, the allow-list says 000S, so the model
    # can only ever name the size that is actually for sale at that length.
    ranked = [label for label in (match_label(m) for m in matches) if label]

    # The alteration, from the engine. The brand the shopper named comes first;
    # with no brand there is no single garment to hem.
    hem_in = None
    if brand_id:
        for match in matches:
            if match.get("brand", {}).get("id") == brand_id and match.get("hemIn") is not None:
                hem_in = match["hemIn"]
                break

    close = _is_close_call(matches)
    # Whether the row behind the top pick is published or graded. For a petite
    # frame it is almost always graded: the brands stock the size and leave it
    # off the chart.
    estimated = bool(matches and matches[0].get("chartEstimated"))

    log.info(
        "engine.done",
        brand_id=brand_id,
        ranked=ranked[:5],
        close_call=close,
        chart_estimated=estimated,
        hem_in=hem_in,
    )
    return {
        "engine_result": payload,
        "ranked_sizes": ranked,
        "is_close_call": close,
        "chart_estimated": estimated,
        "hem_in": hem_in,
        "engine_error": None,
    }
