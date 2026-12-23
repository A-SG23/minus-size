"""R4: the recommend node. The model chooses and explains; it does not compute.

Three guards sit between the model and the answer:

1. `size` is validated against `ranked_sizes`. A label the engine never ranked is
   rejected and the engine's own top pick is used instead, with the substitution
   logged. The model cannot introduce a size.
2. `alteration` is written from the engine's `hemIn`, never by the model. The
   alteration is a number, and numbers come from the engine.
3. `sources` are filtered to notes that were actually retrieved. A citation the
   model invented is dropped rather than shown.
"""

from __future__ import annotations

import structlog
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from agent.config import get_settings
from agent.prompts.persona import PERSONA
from agent.prompts.recommend import (
    BODY_HEADER,
    NO_NOTES,
    NOTES_HEADER,
    OPTIONS_HEADER,
    RECOMMEND_SYSTEM,
)
from agent.schemas import ModelAnswer, Recommendation, Source
from agent.sizing import reconcile
from agent.state import AgentState

log = structlog.get_logger(__name__)


def _model() -> ChatGoogleGenerativeAI:
    settings = get_settings()
    kwargs: dict = {
        "model": settings.chat_model,
        "google_api_key": settings.google_api_key.get_secret_value(),
        # Low but not zero: the reasons should read like a person wrote them,
        # while the size choice is constrained by the allow-list anyway.
        "temperature": 0.3,
    }
    # Only sent when set: flash-lite rejects the parameter with a 400 rather
    # than ignoring it.
    if settings.chat_thinking_budget is not None:
        kwargs["thinking_budget"] = settings.chat_thinking_budget
    return ChatGoogleGenerativeAI(**kwargs)


#: Measurement key -> what a person calls it. Anything not listed is left out
#: rather than shown under its camelCase name: an unexplained figure in a reason
#: is worse than one fewer reason.
BODY_LABELS: dict[str, str] = {
    "waistIn": "waist",
    "hipIn": "hip",
    "underbustIn": "rib cage",
    "bustIn": "bust",
    "inseamIn": "inseam",
    "heightIn": "height",
}


def _body_block(state: AgentState) -> str:
    """The shopper's own measurements, so "your waist" has a number behind it.

    Without this the only waist in the context is the garment's, and the model
    reaches for it — which is how an answer came to tell a 22" waist it was 23".
    """
    measurements = state.get("measurements") or {}
    parts = [
        f'{name} {measurements[key]}"'
        for key, name in BODY_LABELS.items()
        if isinstance(measurements.get(key), (int, float))
    ]
    return ", ".join(parts)


def _options_block(state: AgentState, ranked: list[str]) -> str:
    """Each candidate size with the engine's own findings about it.

    This is the difference between an answer that says "this is the recommended
    match" and one that says "their 000 is a 22.5-inch waist against your 22".
    The engine already computes the waist gap, where the rise lands, the nearest
    inseam, and its own reasons and cautions — all concrete and all numeric. The
    model's job is to choose among them and put them in the shopper's words, not
    to generate facts of its own, so it has to be given the facts.
    """
    result = state.get("engine_result") or {}
    matches: list[dict] = []
    for group in ("bottoms", "bras"):
        matches.extend((result.get(group) or {}).get("matches", []))

    by_label: dict[str, dict] = {}
    for match in matches:
        label = (match.get("size") or {}).get("label")
        if label and label not in by_label:
            by_label[label] = match

    lines = []
    for label in ranked:
        match = by_label.get(label, {})
        facts = []

        size = match.get("size") or {}
        chart = ", ".join(
            f"{key.replace('In', '')} {value}\""
            for key, value in size.items()
            if key.endswith("In") and isinstance(value, (int, float))
        )
        if chart:
            facts.append(f"their chart: {chart}")
        if match.get("chartEstimated"):
            facts.append("this chart row is estimated, not published")

        if isinstance(match.get("waistGapIn"), (int, float)) and match["waistGapIn"]:
            facts.append(f"waistband sits {match['waistGapIn']}\" off your waist")
        if match.get("riseSits"):
            facts.append(f"rise lands {match['riseSits']}")
        if isinstance(match.get("bestInseam"), (int, float)):
            facts.append(f"closest inseam {match['bestInseam']}\"")

        facts.extend(match.get("reasons") or [])
        facts.extend(f"caution: {c}" for c in (match.get("cautions") or []))

        detail = "; ".join(facts) if facts else "no further detail"
        lines.append(f"- {label} — {detail}")

    return "\n".join(lines)


def describe_alteration(hem_in: float | None) -> str | None:
    """The alteration note, in plain words, from the engine's number.

    Under half an inch is not an alteration — no tailor charges for it and no
    shopper notices it — so it reads as nothing to do rather than as a tiny task.
    """
    if hem_in is None or hem_in < 0.5:
        return None
    rounded = round(hem_in * 2) / 2
    if rounded == 0.5:
        return "hem half an inch"
    inches = int(rounded) if rounded == int(rounded) else rounded
    return f"hem {inches} inch{'es' if rounded != 1 else ''}"


def _available_labels(state: AgentState, ranked: list[str]) -> list[str]:
    """Every label this brand carries, as the engine reports it.

    Bottoms matches carry `brand.sizeLabels`; bra matches do not. Where it is
    missing the ranked candidates stand in — narrower, but still the engine's
    list rather than one made up here.
    """
    result = state.get("engine_result") or {}
    request = state.get("request")
    brand_id = request.brand_id if request else None

    for group in ("bottoms", "bras"):
        for match in (result.get(group) or {}).get("matches", []):
            brand = match.get("brand") or {}
            if brand.get("id") == brand_id and brand.get("sizeLabels"):
                return [str(label) for label in brand["sizeLabels"]]
    return ranked


def _chart_row(state: AgentState) -> dict | None:
    """The size-chart row behind the pick, for user story 4."""
    result = state.get("engine_result") or {}
    request = state.get("request")
    brand_id = request.brand_id if request else None
    if not brand_id:
        return None
    for group in ("bottoms", "bras"):
        for match in (result.get(group) or {}).get("matches", []):
            if match.get("brand", {}).get("id") == brand_id:
                return match.get("size")
    return None


def _no_chart_answer(state: AgentState) -> dict:
    """What to say when there is nothing to choose among.

    No ranking means no recommendation. Saying so is the honest answer, and the
    PRD's risk table names guessing from a similar brand as the first failure to
    avoid.
    """
    request = state.get("request")
    brand = (request.brand_name if request else None) or "that brand"
    log.info("recommend.no_chart", brand=brand, error=state.get("engine_error"))
    return {
        "recommendation": None,
        "messages": [
            AIMessage(
                content=(
                    f"I don't have a size chart for {brand} yet, so I won't guess — "
                    "a number from a different brand's cut would just be a confident "
                    "wrong answer. If you can find their chart, I can size it properly."
                )
            )
        ],
    }


async def recommend_node(state: AgentState) -> dict:
    """Pick among the engine's sizes, explain it, and attach the alteration."""
    ranked = state.get("ranked_sizes") or []
    if not ranked:
        return _no_chart_answer(state)

    notes = state.get("notes") or []
    notes_block = (
        "\n".join(f"[{n['label']}] {n['content']}" for n in notes) if notes else NO_NOTES
    )

    request = state.get("request")
    context = [
        f"Brand: {request.brand_name or request.brand_id}" if request else "",
        f"Item: {request.item_name}" if request and request.item_name else "",
        f"Fit they want: {request.fit_intent}" if request and request.fit_intent else "",
        (
            f"They asked about size {request.requested_size} by name. The "
            f"difference between that and your pick is explained for them "
            f"separately, so do NOT narrate the swap in your reasons — give the "
            f"fit facts. Just never write as though {request.requested_size} is "
            f"the size you are recommending."
            if request and request.requested_size
            else ""
        ),
        f"{BODY_HEADER}\n{_body_block(state)}" if _body_block(state) else "",
        f"{OPTIONS_HEADER}\n{_options_block(state, ranked)}",
        f"{NOTES_HEADER}\n{notes_block}" if notes else NO_NOTES,
    ]

    structured = _model().with_structured_output(ModelAnswer)
    answer: ModelAnswer = await structured.ainvoke(
        [
            SystemMessage(content=f"{PERSONA}\n\n{RECOMMEND_SYSTEM}"),
            HumanMessage(content="\n\n".join(p for p in context if p)),
        ]
    )

    # Guard 1: the size must be one the engine ranked.
    size = answer.size.strip()
    if size not in ranked:
        log.warning("recommend.size_not_ranked", model_said=size, ranked=ranked[:5])
        size = ranked[0]

    # Guard 3: only notes that were actually retrieved may be cited.
    retrieved = {n["label"]: n for n in notes}
    sources = [
        Source(label=label, url=retrieved[label].get("url"), kind="fit_note")
        for label in answer.used_source_labels
        if label in retrieved
    ]
    if request and request.brand_id:
        sources.append(
            Source(label=f"{request.brand_name or request.brand_id} size chart", kind="size_chart")
        )

    recommendation = Recommendation(
        size=size,
        confidence=answer.confidence,
        # Guard 2: the alteration is the engine's number, not the model's.
        alteration=describe_alteration(state.get("hem_in")),
        reasons=answer.reasons,
        sources=sources,
        chart_row=_chart_row(state),
        # Guard 4: she named a size, so the answer owes her an account of it.
        # Computed here rather than asked of the model, because the failure this
        # fixes was the model quietly swapping 000L for 000R and saying nothing.
        size_note=reconcile(
            request.requested_size if request else None,
            size,
            _available_labels(state, ranked),
        ),
    )

    log.info(
        "recommend.done",
        size=recommendation.size,
        confidence=recommendation.confidence,
        alteration=recommendation.alteration,
        sources=[s.label for s in recommendation.sources],
    )
    return {"recommendation": recommendation}
