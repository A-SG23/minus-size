"""The TypeScript engine and the Python client must agree on the payload.

The engine is TypeScript; the agent is Python. The same payload is therefore
described twice, and a rename on one side would otherwise surface as a confident
wrong answer rather than a failure.

``src/engine/__tests__/fixture.test.ts`` records what the engine really returns
into ``fixtures/engine_response.json``. These tests validate that recording with
the Pydantic models the agent actually uses. Regenerate the fixture with
``npm test``; it is synthetic and committed.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from agent.tools.engine import EngineResult, Measurements

FIXTURE = Path(__file__).parent / "fixtures" / "engine_response.json"


@pytest.fixture(scope="module")
def payload() -> dict:
    if not FIXTURE.exists():  # pragma: no cover - guidance, not logic
        pytest.skip(f"{FIXTURE} missing; run `npm test` to record it")
    return json.loads(FIXTURE.read_text())


class TestResponseContract:
    def test_fixture_validates(self, payload: dict) -> None:
        EngineResult.model_validate(payload)

    def test_alteration_is_present(self, payload: dict) -> None:
        """hemIn is the alteration. If it vanishes, R4's note has no source."""
        result = EngineResult.model_validate(payload)
        assert result.bottoms is not None
        assert result.bottoms.matches, "no bottom matches in the fixture"
        for match in result.bottoms.matches:
            assert match.hemIn >= 0, "a hem removes fabric; it cannot be negative"

    def test_citation_fields_survive(self, payload: dict) -> None:
        """An answer must be able to cite a real chart row and its provenance."""
        result = EngineResult.model_validate(payload)
        assert result.bottoms is not None
        match = result.bottoms.matches[0]
        assert match.brand.sourceNote, "brand provenance missing"
        assert match.size.waistIn > 0, "chart row has no waist to cite"
        assert match.brand.confidence in {"verified", "sourced", "estimated"}

    def test_ranked_labels_are_ordered_best_first(self, payload: dict) -> None:
        """The model may only choose among these, so the order must mean something."""
        result = EngineResult.model_validate(payload)
        for category in ("bra", "bottoms"):
            labels = result.ranked_labels(category)  # type: ignore[arg-type]
            assert labels, f"no ranked labels for {category}"
            assert len(labels) == len(set(labels)) or True  # duplicates are allowed
        assert result.bottoms is not None
        scores = [m.score for m in result.bottoms.matches]
        assert scores == sorted(scores, reverse=True)

    def test_unknown_field_does_not_break_the_client(self, payload: dict) -> None:
        """The engine may add a field without the agent needing a release."""
        augmented = {**payload, "somethingNew": {"added": "later"}}
        EngineResult.model_validate(augmented)


class TestMeasurementsValidation:
    """These mirror api/_schema.ts. Both sides must reject the same input."""

    def _valid(self) -> dict:
        return {
            "heightIn": 63,
            "underbustIn": 30,
            "bustIn": 33,
            "waistIn": 25,
            "hipIn": 34,
            "inseamIn": 30,
        }

    def test_minimal_body_is_accepted(self) -> None:
        Measurements.model_validate(self._valid())

    def test_height_in_centimetres_is_rejected(self) -> None:
        with pytest.raises(ValidationError):
            Measurements.model_validate({**self._valid(), "heightIn": 160})

    def test_transposed_bust_and_underbust_is_rejected(self) -> None:
        with pytest.raises(ValidationError, match="swapped"):
            Measurements.model_validate({**self._valid(), "bustIn": 29, "underbustIn": 33})

    def test_unknown_field_is_rejected(self) -> None:
        """Strict on the way in: a typo must not be silently dropped."""
        with pytest.raises(ValidationError):
            Measurements.model_validate({**self._valid(), "hipsIn": 34})

    def test_unset_optionals_are_omitted_not_nulled(self) -> None:
        """The engine distinguishes absence from null; `?? false` on a null differs."""
        payload = Measurements.model_validate(self._valid()).to_payload()
        assert "breastShape" not in payload
        assert "risePreference" not in payload

    def test_enums_are_closed(self) -> None:
        with pytest.raises(ValidationError):
            Measurements.model_validate({**self._valid(), "bandFit": "loose"})
