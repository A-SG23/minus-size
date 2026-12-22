"""The Miss Minus graph.

    parse -> profile -> engine -> [ask?] -> [retrieve?] -> recommend

Two decisions, both from the PRD: "Miss Minus searches or asks follow-up
questions only when the engine is unsure about the answer."

    after engine:  is a clarifying question worth asking, and is there budget?
    after ask:     did the answer change the inputs enough to re-run the engine?
    before recommend: does this need fit notes at all?

The ordering is deliberate. The engine always runs first, so every later
decision is made against real fit maths rather than a guess. A clarifying
question comes before retrieval because an answer can change the ranking that
retrieval would be disambiguating, which would waste the search.
"""

from __future__ import annotations

import structlog
from langgraph.graph import END, START, StateGraph

from agent.config import MAX_CLARIFYING_QUESTIONS
from agent.nodes.ask import ask_node, next_question
from agent.nodes.engine import engine_node
from agent.nodes.parse import parse_node
from agent.nodes.profile import profile_node
from agent.nodes.recommend import recommend_node
from agent.nodes.retrieve import retrieval_reason, retrieve_node
from agent.state import AgentState

log = structlog.get_logger(__name__)


def route_after_engine(state: AgentState) -> str:
    """Decision 1: ask, or carry on?

    The R5 cap is enforced here rather than in the prompt. `next_question`
    returns None once the budget is spent, so the graph cannot ask a third
    question even if a gap remains — it states an assumption instead.
    """
    if state.get("engine_error"):
        # No ranking to refine. Explaining the gap is the answer.
        return "recommend"
    if next_question(state) is not None:
        return "ask"
    return route_before_recommend(state)


def route_after_ask(state: AgentState) -> str:
    """Decision 2: re-run the engine, or go on to the answer?

    An answer that filled in a measurement changes the engine's ranking, so the
    engine has to run again — otherwise the question was decorative. An answer
    that only recorded a preference does not.
    """
    if state.get("questions_asked", 0) > MAX_CLARIFYING_QUESTIONS:
        return "recommend"
    # The ask node merges answers into `measurements`, so a re-run is the honest
    # default: the engine is cheap next to a wrong size.
    return "engine"


def route_before_recommend(state: AgentState) -> str:
    """Decision 3: are fit notes needed?

    R3 makes retrieval conditional. Searching when the maths already picked a
    clear winner costs a call and dilutes the answer with notes nobody needed.
    """
    return "retrieve" if retrieval_reason(state) != "none" else "recommend"


def build_graph() -> StateGraph:
    """The graph, uncompiled. Compiled separately so tests can use a stub saver."""
    builder = StateGraph(AgentState)

    builder.add_node("parse", parse_node)
    builder.add_node("profile", profile_node)
    builder.add_node("engine", engine_node)
    builder.add_node("ask", ask_node)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("recommend", recommend_node)

    builder.add_edge(START, "parse")
    builder.add_edge("parse", "profile")
    builder.add_edge("profile", "engine")

    builder.add_conditional_edges(
        "engine",
        route_after_engine,
        {"ask": "ask", "retrieve": "retrieve", "recommend": "recommend"},
    )
    builder.add_conditional_edges(
        "ask",
        route_after_ask,
        {"engine": "engine", "recommend": "recommend"},
    )
    builder.add_edge("retrieve", "recommend")
    builder.add_edge("recommend", END)

    return builder


async def compile_graph(checkpointer=None):
    """Compile with a checkpointer. Without one, interrupts cannot resume.

    Passing None is valid and useful in tests, where a single pass through the
    graph is what is being checked.
    """
    return build_graph().compile(checkpointer=checkpointer)
