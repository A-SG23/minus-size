"""Per-user memory: who is asking, and what the agent may load for them.

The property that matters most: a user id is only ever the one Supabase Auth
verified from the bearer token. The body cannot name one, and a token that does
not verify leaves the request anonymous rather than failing it.
"""

from __future__ import annotations

import re
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

import agent.auth as auth
from agent.nodes import profile as profile_module
from agent.schemas import Recommendation, Source

REPO = Path(__file__).resolve().parents[2]


# -- bearer_token ------------------------------------------------------------


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, None),
        ("", None),
        ("Bearer abc.def.ghi", "abc.def.ghi"),
        ("bearer abc.def.ghi", "abc.def.ghi"),
        ("  Bearer   abc  ", "abc"),
        ("Basic dXNlcjpwYXNz", None),
        ("Bearer", None),
        ("Bearer " + "x" * (auth.MAX_TOKEN_CHARS + 1), None),
    ],
)
def test_bearer_token_parsing(header: str | None, expected: str | None) -> None:
    assert auth.bearer_token(header) == expected


# -- verified_user_id ----------------------------------------------------------


class FakeAuth:
    def __init__(self, result: Any = None, error: Exception | None = None) -> None:
        self.result = result
        self.error = error
        self.tokens: list[str] = []

    def get_user(self, token: str) -> Any:
        self.tokens.append(token)
        if self.error:
            raise self.error
        return self.result


def install_auth(monkeypatch: pytest.MonkeyPatch, fake: FakeAuth) -> None:
    monkeypatch.setattr(auth, "service_client", lambda: SimpleNamespace(auth=fake))


@pytest.mark.asyncio
async def test_no_header_is_anonymous_without_a_network_call(monkeypatch) -> None:
    def explode():
        raise AssertionError("must not reach Supabase without a token")

    monkeypatch.setattr(auth, "service_client", explode)
    assert await auth.verified_user_id(None) is None


@pytest.mark.asyncio
async def test_a_genuine_token_yields_its_user_id(monkeypatch) -> None:
    fake = FakeAuth(result=SimpleNamespace(user=SimpleNamespace(id="uid-123")))
    install_auth(monkeypatch, fake)
    assert await auth.verified_user_id("Bearer tok") == "uid-123"
    assert fake.tokens == ["tok"]


@pytest.mark.asyncio
async def test_a_rejected_token_is_anonymous_not_an_error(monkeypatch) -> None:
    install_auth(monkeypatch, FakeAuth(error=RuntimeError("invalid JWT")))
    assert await auth.verified_user_id("Bearer forged") is None


@pytest.mark.asyncio
async def test_a_token_with_no_user_is_anonymous(monkeypatch) -> None:
    install_auth(monkeypatch, FakeAuth(result=SimpleNamespace(user=None)))
    assert await auth.verified_user_id("Bearer tok") is None


# -- the routes ------------------------------------------------------------------


class StubGraph:
    def __init__(self, result: dict) -> None:
        self.result = result
        self.states: list[Any] = []

    async def ainvoke(self, state: Any, config: Any = None) -> dict:
        self.states.append(state)
        return self.result


RECOMMENDATION = Recommendation(
    size="000R",
    confidence="high",
    alteration=None,
    reasons=["Their 000R is a 22.5-inch waist against your 22."],
    sources=[Source(label="Aeropostale size chart", kind="size_chart")],
)


@pytest.fixture
def api(monkeypatch: pytest.MonkeyPatch):
    import agent.main as main
    import agent.routes.chat as chat_module
    import agent.routes.feedback as feedback_module

    graph = StubGraph({"recommendation": RECOMMENDATION, "questions_asked": 0, "messages": []})
    saved: dict[str, Any] = {}

    async def verify(header: str | None) -> str | None:
        return "uid-verified" if header == "Bearer good" else None

    def save_recommendation(**kwargs: Any) -> str:
        saved["recommendation"] = kwargs
        return "rec-1"

    def save_feedback(**kwargs: Any) -> str:
        saved["feedback"] = kwargs
        return "fb-1"

    monkeypatch.setattr(main, "get_graph", lambda: graph)
    monkeypatch.setattr(chat_module, "verified_user_id", verify)
    monkeypatch.setattr(chat_module, "save_recommendation", save_recommendation)
    monkeypatch.setattr(feedback_module, "verified_user_id", verify)
    monkeypatch.setattr(feedback_module, "save_feedback", save_feedback)
    return TestClient(main.app), graph, saved


def test_chat_refuses_a_user_id_in_the_body(api) -> None:
    client, graph, _ = api
    response = client.post("/chat", json={"thread_id": "t1", "message": "hi", "user_id": "someone-else"})
    assert response.status_code == 422
    assert graph.states == []


def test_feedback_refuses_a_user_id_in_the_body(api) -> None:
    client, _, saved = api
    response = client.post(
        "/feedback", json={"recommendation_id": "rec-1", "outcome": "fit", "user_id": "someone-else"}
    )
    assert response.status_code == 422
    assert "feedback" not in saved


def test_chat_uses_the_verified_id(api) -> None:
    client, graph, saved = api
    response = client.post(
        "/chat", json={"thread_id": "t1", "message": "hi"}, headers={"Authorization": "Bearer good"}
    )
    assert response.status_code == 200
    assert graph.states[0]["user_id"] == "uid-verified"
    assert saved["recommendation"]["user_id"] == "uid-verified"


def test_chat_with_a_bad_token_still_answers_anonymously(api) -> None:
    client, graph, saved = api
    response = client.post(
        "/chat", json={"thread_id": "t1", "message": "hi"}, headers={"Authorization": "Bearer bad"}
    )
    assert response.status_code == 200
    assert graph.states[0]["user_id"] is None
    assert saved["recommendation"]["user_id"] is None


def test_feedback_uses_the_verified_id(api) -> None:
    client, _, saved = api
    response = client.post(
        "/feedback",
        json={"recommendation_id": "rec-1", "outcome": "fit"},
        headers={"Authorization": "Bearer good"},
    )
    assert response.status_code == 200
    assert saved["feedback"]["user_id"] == "uid-verified"


def test_cors_lets_the_browser_send_the_token(api) -> None:
    client, _, _ = api
    from agent.config import get_settings

    origin = get_settings().cors_origin_list[0]
    response = client.options(
        "/chat",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert response.status_code == 200
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


# -- the profile node ------------------------------------------------------------


def test_profile_columns_match_the_migration() -> None:
    """Every mapped column exists in user_profiles, so the select cannot 400."""
    sql = (REPO / "supabase/migrations/0003_users.sql").read_text()
    body = sql.split("create table if not exists public.user_profiles (", 1)[1].split(");", 1)[0]
    columns = set(re.findall(r"^\s{2}([a-z_]+)\s+(?:numeric|text|uuid|timestamptz)", body, re.M))
    assert set(profile_module.PROFILE_COLUMNS) <= columns


def test_a_row_becomes_engine_measurements() -> None:
    row = {
        "height_in": "64.50",
        "underbust_in": 28,
        "bust_in": 30,
        "waist_in": 22,
        "hip_in": 30,
        "inseam_in": 31,
        "band_fit": "relaxed",
        "waist_to_floor_in": None,
    }
    m = profile_module.measurements_from_row(row)
    assert m["heightIn"] == 64.5
    assert m["bandFit"] == "relaxed"
    assert "waistToFloorIn" not in m
    assert profile_module.has_required_measurements(m)


class FakeQuery:
    def __init__(self, rows: list[dict]) -> None:
        self.rows = rows
        self.selected: str | None = None
        self.filters: list[tuple[str, str]] = []

    def table(self, name: str) -> "FakeQuery":
        assert name == "user_profiles"
        return self

    def select(self, columns: str) -> "FakeQuery":
        self.selected = columns
        return self

    def eq(self, column: str, value: str) -> "FakeQuery":
        self.filters.append((column, value))
        return self

    def limit(self, n: int) -> "FakeQuery":
        return self

    def execute(self) -> Any:
        return SimpleNamespace(data=self.rows)


SAVED_ROW = {
    "height_in": 64.5,
    "underbust_in": 28,
    "bust_in": 30,
    "waist_in": 22,
    "hip_in": 30,
    "inseam_in": 31,
}


@pytest.mark.asyncio
async def test_profile_node_loads_the_verified_users_row(monkeypatch) -> None:
    fake = FakeQuery([SAVED_ROW])
    monkeypatch.setattr(profile_module, "service_client", lambda: fake)
    result = await profile_module.profile_node({"user_id": "uid-1", "measurements": None})  # type: ignore[arg-type]
    assert result["measurements_from_profile"] is True
    assert result["measurements"]["waistIn"] == 22.0
    assert fake.filters == [("user_id", "uid-1")]
    assert "measurements" not in (fake.selected or "").split(",")


@pytest.mark.asyncio
async def test_measurements_sent_with_the_request_win(monkeypatch) -> None:
    def explode():
        raise AssertionError("must not read storage when the request has measurements")

    monkeypatch.setattr(profile_module, "service_client", explode)
    sent = profile_module.measurements_from_row(SAVED_ROW)
    result = await profile_module.profile_node({"user_id": "uid-1", "measurements": sent})  # type: ignore[arg-type]
    assert result == {"measurements_from_profile": False}


@pytest.mark.asyncio
async def test_no_saved_row_is_not_an_error(monkeypatch) -> None:
    monkeypatch.setattr(profile_module, "service_client", lambda: FakeQuery([]))
    result = await profile_module.profile_node({"user_id": "uid-1", "measurements": None})  # type: ignore[arg-type]
    assert result == {"measurements_from_profile": False}
