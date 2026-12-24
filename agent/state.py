"""The graph's state.

One typed object threaded through every node, so what a node may read and write
is visible rather than conventional. Fields are grouped by the node that owns
them; a node writes its own group and reads others'.

`questions_asked` is the one field with a hard rule attached: R5 caps clarifying
questions at two, and the cap is enforced by the graph's routing rather than by
asking the model to restrain itself.
"""

from __future__ import annotations

from typing import Annotated, Any, Literal, TypedDict

from langgraph.graph.message import add_messages

from agent.schemas import ClarifyingQuestion, ParsedRequest, Recommendation

#: Why the graph decided to retrieve. Recorded because R3 makes retrieval
#: conditional, and "why did it search?" is the first question of any trace.
RetrievalReason = Literal[
    "close_call", "quirky_category", "chart_estimated", "named_brand", "unknown_brand", "none"
]


class AgentState(TypedDict, total=False):
    """Everything the graph carries. `total=False`: nodes fill in their own part."""

    # -- conversation ------------------------------------------------------
    #: Appended to, never replaced, so a clarifying question and its answer
    #: both survive the interrupt.
    messages: Annotated[list, add_messages]

    #: Stable across a conversation; also the checkpointer's thread key.
    thread_id: str
    user_id: str | None

    # -- parse node (R1) ---------------------------------------------------
    request: ParsedRequest | None

    # -- profile node (R8) -------------------------------------------------
    #: The 11 measurements, engine-named. Loaded from `user_profiles` when the
    #: shopper has one, so they never re-enter them.
    measurements: dict[str, Any] | None
    #: True when the measurements came from storage rather than this turn.
    measurements_from_profile: bool

    # -- engine node (R2) --------------------------------------------------
    #: The engine's full response, as validated by agent.tools.engine.
    engine_result: dict[str, Any] | None
    #: Size labels the model may choose among, best first. The allow-list.
    ranked_sizes: list[str]
    #: Set when the engine's top two are too close to separate on maths alone.
    is_close_call: bool
    #: True when the recommended row is a graded estimate rather than a published
    #: figure. The brands stock a 000 and a 22 without publishing either, so this
    #: is the normal case for a petite frame, not the exception.
    chart_estimated: bool
    #: Inches to come off the hem, from the engine. The model never writes this.
    hem_in: float | None
    #: Populated when the brand has no chart, so the agent can say so.
    engine_error: str | None

    # -- retrieve node (R3) ------------------------------------------------
    notes: list[dict[str, Any]]
    retrieval_reason: RetrievalReason

    # -- ask node (R5) -----------------------------------------------------
    pending_question: ClarifyingQuestion | None
    #: Counts toward the cap of two. Incremented by the ask node, read by the
    #: router, which is what actually enforces R5.
    questions_asked: int

    # -- recommend node (R4) -----------------------------------------------
    recommendation: Recommendation | None
    #: Stated when the agent proceeded without an answer it would have liked,
    #: so an assumption is never silent.
    assumptions: list[str]


def new_state(thread_id: str, user_id: str | None = None) -> AgentState:
    """A state with every counter and list initialised.

    Nodes may then append without checking for absence first, which is what
    keeps them readable.
    """
    return AgentState(
        messages=[],
        thread_id=thread_id,
        user_id=user_id,
        request=None,
        measurements=None,
        measurements_from_profile=False,
        engine_result=None,
        ranked_sizes=[],
        is_close_call=False,
        hem_in=None,
        engine_error=None,
        notes=[],
        retrieval_reason="none",
        pending_question=None,
        questions_asked=0,
        recommendation=None,
        assumptions=[],
    )
