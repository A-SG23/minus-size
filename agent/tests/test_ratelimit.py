"""The hourly cap on the public service: the window, and the 429 it produces."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from agent.ratelimit import SlidingWindow


class Clock:
    def __init__(self) -> None:
        self.t = 1000.0

    def __call__(self) -> float:
        return self.t


class TestTheWindow:
    def test_it_allows_up_to_the_limit_and_then_refuses(self) -> None:
        window = SlidingWindow(3, 3600, clock=Clock())
        assert [window.allow() for _ in range(4)] == [True, True, True, False]

    def test_room_comes_back_as_the_oldest_hit_ages_out(self) -> None:
        clock = Clock()
        window = SlidingWindow(2, 3600, clock=clock)
        window.allow()
        clock.t += 1800
        window.allow()
        assert not window.allow()

        clock.t += 1800  # the first hit is now exactly an hour old
        assert window.allow()
        assert not window.allow()

    def test_retry_after_counts_down_to_the_oldest_hit_leaving(self) -> None:
        clock = Clock()
        window = SlidingWindow(1, 3600, clock=clock)
        assert window.retry_after_s() == 0
        window.allow()
        clock.t += 3599.2
        assert window.retry_after_s() == 1
        clock.t += 1
        assert window.retry_after_s() == 0

    def test_a_limit_below_one_is_refused_rather_than_read_as_unlimited(self) -> None:
        with pytest.raises(ValueError):
            SlidingWindow(0, 3600)


def test_the_service_answers_429_once_the_hour_is_spent(monkeypatch: pytest.MonkeyPatch) -> None:
    import agent.main as main

    monkeypatch.setattr(main, "_limiter", SlidingWindow(1, 3600))
    api = TestClient(main.app)

    # Malformed on purpose: the cap sits in front of validation, so a 422
    # still spends the budget, and no graph or database is needed to show it.
    first = api.post("/chat", json={})
    second = api.post("/chat", json={})
    assert first.status_code == 422
    assert second.status_code == 429
    assert "a lot of questions" in second.json()["detail"]
    assert int(second.headers["retry-after"]) > 0

    # Feedback shares the budget; the health check never touches it.
    assert api.post("/feedback", json={}).status_code == 429
    assert api.get("/health").status_code == 200


def test_the_429_carries_cors_headers_so_the_panel_can_read_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import agent.main as main

    origin = main.get_settings().cors_origin_list[0]
    monkeypatch.setattr(main, "_limiter", SlidingWindow(1, 3600))
    api = TestClient(main.app)
    api.post("/chat", json={}, headers={"origin": origin})
    refused = api.post("/chat", json={}, headers={"origin": origin})
    assert refused.status_code == 429
    assert refused.headers["access-control-allow-origin"] == origin
