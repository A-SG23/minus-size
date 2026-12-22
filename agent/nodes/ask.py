"""R5: the ask node. At most two clarifying questions, then answer.

The cap is enforced by the router reading `questions_asked`, not by asking the
model to show restraint. This node decides *what* is worth asking; the graph
decides whether there is any budget left to ask it.

Which gap is worth a question is not a judgement call — it is measured. For
bras, `bandFit` and `breastFootprint` have to be asked together: with body_1's
six required numbers the engine returns 30A, with either one of those fields
added it returns 32AA or 30B, and only with both does it return the 32A the
wearer actually owns. One without the other is worse than neither, so they are
one question.
"""

from __future__ import annotations

import structlog
from langgraph.types import interrupt

from agent.config import MAX_CLARIFYING_QUESTIONS
from agent.schemas import ClarifyingQuestion
from agent.state import AgentState

log = structlog.get_logger(__name__)

#: Asked as one question because the engine only lands on the verified size when
#: both are known. Splitting them across two turns spends the whole R5 budget and
#: still risks answering from a half-filled picture.
BRA_QUALITATIVE = ClarifyingQuestion(
    question=(
        "Two quick things about how your bras usually sit: is the band snug or "
        "relaxed on you, and do you fill a cup across its width or sit more toward "
        "the centre?"
    ),
    fields=["bandFit", "breastFootprint"],
    options=["snug band", "relaxed band", "fills the cup width", "sits toward the centre"],
    why="Band fit and cup footprint together decide the band size, and one without the other skews it.",
)

STRETCH = ClarifyingQuestion(
    question="Is the fabric rigid, a little stretchy, or a proper knit?",
    fields=["fabric_stretch"],
    options=["rigid", "a little stretchy", "knit"],
    why="Stretch is worth up to an inch and a half at the waistband, which can be a whole size.",
)

FIT_INTENT = ClarifyingQuestion(
    question="How do you want this to sit — fitted, true to size, or relaxed?",
    fields=["fit_intent"],
    options=["fitted", "true to size", "relaxed"],
    why="It changes which of two close sizes is the better pick.",
)


def next_question(state: AgentState) -> ClarifyingQuestion | None:
    """The highest-value gap left, or None if nothing is worth asking.

    A question has to be able to change the answer. Two things can make it
    unable to:

    - The budget is spent (R5's cap of two).
    - The engine offered fewer than two sizes. With one candidate there is
      nothing an answer could switch to, so the question costs the shopper a
      turn and changes nothing.

    The bra pair is the exception to the second rule. It does not choose between
    ranked sizes, it changes which sizes get ranked at all: with body_1's six
    required numbers the engine returns 30A, and only with both `bandFit` and
    `breastFootprint` does it return the 32A the wearer actually owns. So it is
    asked before the ranking is trusted, not to pick within it.
    """
    if state.get("questions_asked", 0) >= MAX_CLARIFYING_QUESTIONS:
        return None

    request = state.get("request")
    measurements = state.get("measurements") or {}
    category = request.category if request else None

    # Bras: the pair that decides the band, asked together or not at all.
    if category in ("bra", "both"):
        if not measurements.get("bandFit") or not measurements.get("breastFootprint"):
            return BRA_QUALITATIVE

    # Everything below chooses between sizes, so it needs sizes to choose between.
    # The PRD's rule is that Miss Minus asks only when the engine is unsure, and
    # a single ranked size is the engine being certain.
    if len(state.get("ranked_sizes") or []) < 2:
        return None

    # Bottoms: stretch is the single largest lever on a waistband.
    if category in ("bottoms", "both") and request and request.fabric_stretch is None:
        return STRETCH

    # Only worth a question when the maths genuinely did not separate the top two.
    if state.get("is_close_call") and request and request.fit_intent is None:
        return FIT_INTENT

    return None


async def ask_node(state: AgentState) -> dict:
    """Put one question to the shopper and pause the graph until it is answered.

    `interrupt` suspends the run; the checkpointer holds everything in
    `checkpoints` so the conversation resumes exactly here. What comes back is
    whatever the caller resumed with.
    """
    question = next_question(state)
    if question is None:
        return {"pending_question": None}

    asked = state.get("questions_asked", 0) + 1
    log.info("ask.question", fields=question.fields, asked=asked, cap=MAX_CLARIFYING_QUESTIONS)

    answer = interrupt(
        {
            "question": question.question,
            "fields": question.fields,
            "options": question.options,
            "why": question.why,
        }
    )

    # The answer arrives as free text or as a field map. Either is merged into
    # measurements; the request fields are merged by the caller via the next
    # parse pass, so nothing here silently rewrites a parsed value.
    updates: dict = {"questions_asked": asked, "pending_question": None}
    if isinstance(answer, dict):
        merged = {**(state.get("measurements") or {}), **answer}
        updates["measurements"] = merged
        log.info("ask.answered", fields=sorted(answer.keys()))
    elif isinstance(answer, str) and answer.strip():
        updates["messages"] = [{"role": "user", "content": answer}]
        log.info("ask.answered_text")

    return updates
