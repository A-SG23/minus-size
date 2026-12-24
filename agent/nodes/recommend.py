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

import re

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
from agent.sizing import LENGTH_NAMES, length_letter_for, match_label, reconcile, style_note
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
        # The same label the engine node put on the allow-list, so a 000S pick
        # finds its own facts rather than none.
        label = match_label(match)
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

        # The engine's predicted gap, already scaled for where the band sits.
        # Not "off your waist": a low band does not sit at the waist, and that
        # wording is how a Revice answer came to say its waistband stood 2"
        # off her body. The engine's own reason or caution says why.
        gap = match.get("waistGapIn")
        if isinstance(gap, (int, float)) and abs(gap) >= 0.05:
            if gap > 0:
                facts.append(f"predicted back-waistband gap {gap:.1f}\"")
            else:
                facts.append(f"predicted to bind at the hip {abs(gap):.1f}\" before the waistband closes")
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


#: Section labels from the facts block that the model sometimes copies onto
#: a reason. The prompt forbids it; this makes the rule hold when it forgets.
_LABEL_PREFIX = re.compile(r"^\s*(?:caution|note|warning|reason)\s*:\s*", re.IGNORECASE)


def _clean_reason(reason: str) -> str:
    stripped = _LABEL_PREFIX.sub("", reason).strip()
    return stripped[:1].upper() + stripped[1:] if stripped else reason.strip()


_NUMBER = re.compile(r"\d+(?:\.\d+)?")
_WORD = re.compile(r"[a-z0-9.]+")


def _drop_repeats(reasons: list[str]) -> list[str]:
    """Drop a reason that only restates an earlier one.

    Found live, three runs running: an Auden answer gave "Their 32AA is drafted
    for a 32" bust, 2.0" fuller than your 30" bust" and then "Their closest size
    is drafted for a 32" bust, 2.0" fuller than yours". Conservative on purpose:
    a later reason goes only if every figure in it is already in an earlier one
    and most of its words are too, so a reason with a new number always stays.
    """
    kept: list[str] = []
    for reason in reasons:
        numbers = set(_NUMBER.findall(reason))
        words = set(_WORD.findall(reason.lower()))
        repeat = False
        for earlier in kept:
            earlier_words = set(_WORD.findall(earlier.lower()))
            overlap = len(words & earlier_words) / max(1, len(words | earlier_words))
            if numbers and numbers <= set(_NUMBER.findall(earlier)) and overlap >= 0.5:
                repeat = True
                break
        if not repeat:
            kept.append(reason)
    return kept


def _join_notes(*notes: str | None) -> str | None:
    present = [note for note in notes if note]
    return " ".join(present) if present else None


def _brand_match(state: AgentState) -> dict | None:
    """The engine's match for the brand she named, if she named one."""
    result = state.get("engine_result") or {}
    request = state.get("request")
    brand_id = request.brand_id if request else None
    if not brand_id:
        return None
    for group in ("bottoms", "bras"):
        for match in (result.get(group) or {}).get("matches", []):
            if match.get("brand", {}).get("id") == brand_id:
                return match
    return None


def _chart_row(state: AgentState) -> dict | None:
    """The size-chart row behind the pick, for user story 4.

    Labelled as the tag reads. 000S, 000R and 000L share every figure on this
    row, so printing the length she should buy changes no number on it.
    """
    match = _brand_match(state)
    if not match or not match.get("size"):
        return None
    row = dict(match["size"])
    label = match_label(match)
    if label:
        row["label"] = label
    return row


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


def _asked_hint(request) -> str:
    """Tell the model what she named, without letting it narrate the swap."""
    if not request:
        return ""
    named = []
    if request.requested_size:
        named.append(f"size {request.requested_size}")
    if request.requested_length:
        named.append(f"the {request.requested_length} length")
    if not named:
        return ""
    what = " in ".join(named)
    return (
        f"They asked about {what} by name. Any difference between that and your "
        f"pick is explained for them separately, so do NOT narrate it in your "
        f"reasons — give the fit facts. Never write as though what they named is "
        f"what you are recommending."
    )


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
        _asked_hint(request),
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

    # The length the engine chose, named where the style names its lengths.
    match = _brand_match(state) or {}
    best_inseam = match.get("bestInseam")
    style = match.get("style") or {}
    lengths = style.get("lengths")
    chosen_letter = length_letter_for(best_inseam, lengths)
    brand_name = (match.get("brand") or {}).get("name") or (
        request.brand_name if request else None
    )

    recommendation = Recommendation(
        size=size,
        confidence=answer.confidence,
        # Guard 2: the alteration is the engine's number, not the model's.
        alteration=describe_alteration(state.get("hem_in")),
        reasons=_drop_repeats([_clean_reason(reason) for reason in answer.reasons]),
        sources=sources,
        chart_row=_chart_row(state),
        # Guard 4: she named a size, so the answer owes her an account of it.
        # Computed here rather than asked of the model, because the failure this
        # fixes was the model quietly swapping 000L for 000R and saying nothing.
        # The style first: if the answer is about a different jean, every
        # figure after it is too.
        size_note=_join_notes(
            style_note(
                request.requested_style if request else None,
                request.style_name if request else None,
                style.get("name"),
                brand_name or "this brand",
            ),
            reconcile(
                request.requested_size if request else None,
                size,
                _available_labels(state, ranked),
                requested_length=request.requested_length if request else None,
                lengths=lengths,
                chosen_inseam=best_inseam,
                wearer_inseam=(state.get("measurements") or {}).get("inseamIn"),
            ),
        ),
        inseam_in=best_inseam,
        length_name=LENGTH_NAMES.get(chosen_letter) if chosen_letter else None,
        style_name=style.get("name"),
    )

    log.info(
        "recommend.done",
        size=recommendation.size,
        confidence=recommendation.confidence,
        alteration=recommendation.alteration,
        sources=[s.label for s in recommendation.sources],
    )
    return {"recommendation": recommendation}
