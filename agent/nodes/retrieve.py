"""R3: the retrieve node, which does not always run.

The PRD is explicit that fit notes are fetched only when the engine cannot pick
a clear winner, or when the category has known quirks. In practice a named brand
now always searches, because a measured garment outranks any chart; see the
`named_brand` trigger. That conditionality is
the point: retrieval costs a call and dilutes an answer the maths already
settled. The decision lives in the router; this node does the search and records
why it ran.

Every note carries its label, because R3 requires each note used to be cited and
an uncitable note is not usable in an answer.
"""

from __future__ import annotations

import structlog

from agent.state import AgentState
from agent.tools.retrieval import QUIRKY_CATEGORIES, search_notes

log = structlog.get_logger(__name__)

#: More than this and the prompt is mostly notes. The model only needs enough to
#: find a reason to step away from the engine's top pick.
MAX_NOTES = 4

#: The request and the corpus use different words for the same category. The
#: engine speaks of "bottoms" because it ranks bottoms; the knowledge schema says
#: "pants" because that is what a note is about. Filtering on the request's word
#: matched nothing, which was invisible while the corpus was empty and became a
#: silent zero-result the moment it was not.
CATEGORY_IN_CORPUS = {"bottoms": "pants", "bra": "bra", "shirt": "shirt"}


def retrieval_reason(state: AgentState) -> str:
    """Why retrieval should run, or "none". The router reads this."""
    request = state.get("request")
    if state.get("engine_error"):
        # Nothing to disambiguate; the agent is going to explain a gap instead.
        return "none"
    if request and request.unknown_brand:
        return "unknown_brand"
    if request and request.category in QUIRKY_CATEGORIES:
        return "quirky_category"
    if state.get("is_close_call"):
        return "close_call"
    # The third trigger, and in practice the most common one. When the brand
    # does not publish a waist and hip for the size being recommended, a
    # measured garment note is the only real evidence there is — and that is
    # exactly the size a petite frame lands on. Skipping retrieval here means
    # answering from a graded estimate while a tape-measure reading sits unused
    # in the corpus.
    if state.get("chart_estimated"):
        return "chart_estimated"
    # A named brand is enough on its own. The corpus holds tape-measure readings
    # of real garments, and those beat a published chart, not just a graded one:
    # Aeropostale's chart puts a 000 at a 32.5" hip, and the measured pair says
    # it wears with no gap on a 30" one. Until 2026-12-23 the 000 was off their
    # chart, so `chart_estimated` happened to fetch that note; once the chart
    # arrived with the 000 on it, the best evidence in the corpus would have
    # stopped reaching the answer. The search is filtered by brand, so a brand
    # with no notes costs one embedding and returns nothing.
    if request and request.brand_id:
        return "named_brand"
    return "none"


def _query(state: AgentState) -> str:
    """What to search for, in the shopper's own terms where possible."""
    request = state.get("request")
    parts = []
    if request:
        if request.brand_name or request.brand_id:
            parts.append(request.brand_name or request.brand_id or "")
        if request.item_name:
            parts.append(request.item_name)
        if request.category:
            parts.append(request.category)
    # The sizes under consideration sharpen the search: a note about how a 00
    # runs is more use than one about the brand in general.
    parts.extend(state.get("ranked_sizes", [])[:2])
    return " ".join(p for p in parts if p).strip() or "petite fit"


async def retrieve_node(state: AgentState) -> dict:
    """Search fit notes, filtered by brand and category before ranking."""
    reason = retrieval_reason(state)
    request = state.get("request")

    category = request.category if request else None
    notes = search_notes(
        _query(state),
        brand_id=request.brand_id if request else None,
        category=CATEGORY_IN_CORPUS.get(category or ""),
        limit=MAX_NOTES,
    )

    log.info(
        "retrieve.done",
        reason=reason,
        found=len(notes),
        labels=[n.source_label for n in notes],
    )
    return {
        "notes": [
            {
                "content": n.content,
                "label": n.source_label,
                "url": n.source_url,
                "similarity": n.similarity,
            }
            for n in notes
        ],
        "retrieval_reason": reason,
    }
