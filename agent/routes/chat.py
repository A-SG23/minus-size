"""POST /chat — ask Miss Minus a question, and answer her clarifying question.

One endpoint handles both halves of a conversation. A first request carries the
shopper's message; a reply to a clarifying question carries the same thread_id
and an `answers` map. LangGraph's checkpointer holds the suspended run, so the
second request resumes inside the ask node rather than restarting the graph.

Measurements arrive in the request body. A shopper who opted in to being
remembered also sends their Supabase access token as a bearer token; the user id
comes only from verifying that token (agent/auth.py), never from the body, so a
client cannot name someone else's profile.
"""

from __future__ import annotations

import time
from typing import Any

import structlog
from fastapi import APIRouter, Header, HTTPException
from langchain_core.messages import HumanMessage
from langgraph.types import Command
from pydantic import BaseModel, ConfigDict, Field

from agent.auth import verified_user_id
from agent.config import MAX_CLARIFYING_QUESTIONS, get_settings
from agent.persistence import save_recommendation
from agent.schemas import Recommendation
from agent.state import new_state

log = structlog.get_logger(__name__)
router = APIRouter()


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: Identifies the conversation, and is the checkpointer's key. A client
    #: generates one per conversation and reuses it to answer a question.
    thread_id: str = Field(..., min_length=1, max_length=128)
    message: str | None = Field(None, max_length=2000)
    #: The 11 engine-named measurements. Validated by the engine, not here.
    measurements: dict[str, Any] | None = None
    #: Answers to a clarifying question, keyed by the fields it asked for.
    answers: dict[str, Any] | None = None


class PendingQuestion(BaseModel):
    question: str
    fields: list[str]
    options: list[str] = Field(default_factory=list)
    why: str


class ChatResponse(BaseModel):
    thread_id: str
    #: Exactly one of these three is set. A question means the graph is
    #: suspended; a recommendation means it finished; a message means it
    #: finished with something to say but nothing to recommend, which is what a
    #: brand with no size chart gets.
    question: PendingQuestion | None = None
    recommendation: Recommendation | None = None
    message: str | None = None

    recommendation_id: str | None = None
    questions_asked: int = 0
    questions_remaining: int = MAX_CLARIFYING_QUESTIONS
    latency_ms: int = 0


def _interrupt_of(result: dict) -> PendingQuestion | None:
    interrupts = result.get("__interrupt__") or []
    if not interrupts:
        return None
    payload = interrupts[0].value
    return PendingQuestion(
        question=payload.get("question", ""),
        fields=list(payload.get("fields", [])),
        options=list(payload.get("options", [])),
        why=payload.get("why", ""),
    )


def _last_text(result: dict) -> str | None:
    for message in reversed(result.get("messages") or []):
        if getattr(message, "type", None) == "ai":
            return str(message.content)
    return None


@router.post("/chat", response_model=ChatResponse)
async def chat(body: ChatRequest, authorization: str | None = Header(None)) -> ChatResponse:
    from agent.main import get_graph

    if not body.message and not body.answers:
        raise HTTPException(422, "send either a message or answers to a question")

    user_id = await verified_user_id(authorization)

    graph = get_graph()
    config = {"configurable": {"thread_id": body.thread_id}}
    started = time.perf_counter()

    if body.answers:
        # Resuming a suspended run. The graph picks up inside the ask node.
        result = await graph.ainvoke(Command(resume=body.answers), config)
    else:
        state = new_state(body.thread_id, user_id)
        state["messages"] = [HumanMessage(content=body.message or "")]
        if body.measurements:
            state["measurements"] = body.measurements
        result = await graph.ainvoke(state, config)

    latency_ms = int((time.perf_counter() - started) * 1000)

    question = _interrupt_of(result)
    if question is not None:
        # The ask node increments `questions_asked` only after interrupt()
        # returns, which happens on resume — so while a question is pending the
        # state still shows the count from before it. The pending one is counted
        # here instead, otherwise a client is told two questions remain while
        # looking at the first of two.
        asked = result.get("questions_asked", 0) + 1
        log.info("chat.question", thread_id=body.thread_id, fields=question.fields, asked=asked)
        return ChatResponse(
            thread_id=body.thread_id,
            question=question,
            questions_asked=asked,
            questions_remaining=max(0, MAX_CLARIFYING_QUESTIONS - asked),
            latency_ms=latency_ms,
        )

    recommendation = result.get("recommendation")
    recommendation_id = None
    if recommendation is not None:
        recommendation_id = save_recommendation(
            recommendation=recommendation,
            request_text=body.message or "(answered a clarifying question)",
            state=result,
            latency_ms=latency_ms,
            model=get_settings().chat_model,
            user_id=user_id,
        )

    log.info(
        "chat.answered",
        thread_id=body.thread_id,
        size=recommendation.size if recommendation else None,
        latency_ms=latency_ms,
    )
    return ChatResponse(
        thread_id=body.thread_id,
        recommendation=recommendation,
        message=None if recommendation else _last_text(result),
        recommendation_id=recommendation_id,
        questions_asked=result.get("questions_asked", 0),
        questions_remaining=max(0, MAX_CLARIFYING_QUESTIONS - result.get("questions_asked", 0)),
        latency_ms=latency_ms,
    )
