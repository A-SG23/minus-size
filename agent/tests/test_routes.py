"""The HTTP surface, with the graph stubbed.

What is tested here is the contract: that a suspended graph comes back as a
question, a finished one as a recommendation, a brand with no chart as a
message, and that a failed write degrades the answer rather than losing it.
The graph's own behaviour is covered by test_graph.py.
"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from agent.schemas import Recommendation, Source


class StubInterrupt:
    def __init__(self, value: dict) -> None:
        self.value = value


class StubGraph:
    """Returns a prepared result and records how it was invoked."""

    def __init__(self, result: dict) -> None:
        self.result = result
        self.calls: list[tuple[Any, Any]] = []

    async def ainvoke(self, state: Any, config: Any = None) -> dict:
        self.calls.append((state, config))
        return self.result


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch):
    """An app whose graph and persistence are stubbed.

    The lifespan is bypassed deliberately: starting it would open a real
    Postgres pool, and these tests are about the HTTP contract.
    """
    import agent.main as main
    import agent.routes.chat as chat_module

    def make(result: dict, saved_id: str | None = "rec-1"):
        graph = StubGraph(result)
        monkeypatch.setattr(main, "get_graph", lambda: graph)
        monkeypatch.setattr(chat_module, "save_recommendation", lambda **_: saved_id)
        return TestClient(main.app), graph

    return make


RECOMMENDATION = Recommendation(
    size="000R",
    confidence="high",
    alteration=None,
    reasons=["Their 000R is a 22.5-inch waist against your 22."],
    sources=[Source(label="Aeropostale size chart", kind="size_chart")],
)


def test_a_finished_graph_returns_a_recommendation(client) -> None:
    api, _ = client({"recommendation": RECOMMENDATION, "questions_asked": 0, "messages": []})
    response = api.post("/chat", json={"thread_id": "t1", "message": "aeropostale jeans?"})
    assert response.status_code == 200
    body = response.json()
    assert body["recommendation"]["size"] == "000R"
    assert body["recommendation_id"] == "rec-1"
    assert body["question"] is None
    assert body["latency_ms"] >= 0


def test_a_suspended_graph_returns_a_question(client) -> None:
    api, _ = client(
        {
            "__interrupt__": [
                StubInterrupt(
                    {
                        "question": "Band snug or relaxed?",
                        "fields": ["bandFit", "breastFootprint"],
                        "options": ["snug", "relaxed"],
                        "why": "It decides the band size.",
                    }
                )
            ],
            # Nothing asked yet; this interrupt is the first question.
            "questions_asked": 0,
        }
    )
    body = api.post("/chat", json={"thread_id": "t2", "message": "art class bras?"}).json()
    assert body["question"]["fields"] == ["bandFit", "breastFootprint"]
    assert body["recommendation"] is None
    # The pending question counts, so one of the two remains.
    assert body["questions_asked"] == 1
    assert body["questions_remaining"] == 1


def test_answering_a_question_resumes_rather_than_restarting(client) -> None:
    """The point of the checkpointer: a reply must not re-run the graph from
    the top, or the clarifying question is asked forever."""
    from langgraph.types import Command

    api, graph = client({"recommendation": RECOMMENDATION, "questions_asked": 1, "messages": []})
    api.post("/chat", json={"thread_id": "t3", "answers": {"bandFit": "relaxed"}})
    state, config = graph.calls[0]
    assert isinstance(state, Command)
    assert config["configurable"]["thread_id"] == "t3"


def test_a_brand_with_no_chart_returns_a_message_not_a_size(client) -> None:
    """The PRD's first risk. An empty recommendation with an explanation is the
    correct answer, and the client has to be able to tell it apart from an
    error."""
    from langchain_core.messages import AIMessage

    api, _ = client(
        {
            "recommendation": None,
            "questions_asked": 0,
            "messages": [AIMessage(content="I don't have a size chart for Revice yet.")],
        }
    )
    body = api.post("/chat", json={"thread_id": "t4", "message": "revice jeans?"}).json()
    assert body["recommendation"] is None
    assert "Revice" in body["message"]
    assert body["recommendation_id"] is None


def test_a_failed_save_still_returns_the_answer(client) -> None:
    """A logging failure must not cost the shopper their answer. They lose the
    "did it fit?" prompt and nothing else."""
    api, _ = client(
        {"recommendation": RECOMMENDATION, "questions_asked": 0, "messages": []}, saved_id=None
    )
    body = api.post("/chat", json={"thread_id": "t5", "message": "aeropostale?"}).json()
    assert body["recommendation"]["size"] == "000R"
    assert body["recommendation_id"] is None


def test_an_empty_request_is_rejected(client) -> None:
    api, _ = client({})
    assert api.post("/chat", json={"thread_id": "t6"}).status_code == 422


def test_unknown_fields_are_rejected(client) -> None:
    """extra="forbid" on the request: a typo'd field should fail loudly rather
    than being silently dropped."""
    api, _ = client({})
    response = api.post("/chat", json={"thread_id": "t7", "mesage": "typo"})
    assert response.status_code == 422


# -- feedback ---------------------------------------------------------------


def test_feedback_is_recorded(monkeypatch: pytest.MonkeyPatch) -> None:
    import agent.main as main
    import agent.routes.feedback as feedback_module

    captured: dict = {}

    def fake_save(**kwargs):
        captured.update(kwargs)
        return True

    monkeypatch.setattr(feedback_module, "save_feedback", fake_save)
    response = TestClient(main.app).post(
        "/feedback", json={"recommendation_id": "rec-1", "outcome": "fit", "note": "perfect"}
    )
    assert response.status_code == 200
    assert captured["outcome"] == "fit"
    assert captured["note"] == "perfect"


def test_an_invalid_outcome_is_rejected() -> None:
    """The column has a check constraint; rejecting here gives a better error
    than a 500 from Postgres."""
    import agent.main as main

    response = TestClient(main.app).post(
        "/feedback", json={"recommendation_id": "rec-1", "outcome": "kind of fit"}
    )
    assert response.status_code == 422


def test_a_failed_feedback_write_is_a_502_not_a_silent_success(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Fit outcomes are the only ground truth in the project. Losing one
    silently is the data loss that actually costs something."""
    import agent.main as main
    import agent.routes.feedback as feedback_module

    monkeypatch.setattr(feedback_module, "save_feedback", lambda **_: False)
    response = TestClient(main.app).post(
        "/feedback", json={"recommendation_id": "rec-1", "outcome": "too_big"}
    )
    assert response.status_code == 502


def test_a_pending_question_counts_itself(client) -> None:
    """Found live. The ask node increments `questions_asked` only after
    interrupt() returns, which is on resume — so a pending question is not yet
    in the count, and a client looking at the first of two questions was told
    two remained.
    """
    api, _ = client(
        {
            "__interrupt__": [
                StubInterrupt({"question": "q", "fields": ["bandFit"], "options": [], "why": "w"})
            ],
            "questions_asked": 0,
        }
    )
    body = api.post("/chat", json={"thread_id": "t8", "message": "bras?"}).json()
    assert body["questions_asked"] == 1
    assert body["questions_remaining"] == 1
