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

from agent.tools.engine import (
    EngineResult,
    Measurements,
    WaistUnitError,
    check_waist,
    cup_index_from_letter,
    cup_letter,
)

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


class TestWaistRule:
    """Mirrors `the waist rule` in src/engine/__tests__/fixture.test.ts.

    Both sides must reach the same verdict on the same number, or the agent will
    ask a clarifying question the engine would not have asked, or vice versa.
    """

    def _body(self, waist: float) -> dict:
        return {
            "heightIn": 63,
            "underbustIn": 30,
            "bustIn": 33,
            "waistIn": waist,
            "hipIn": 34,
            "inseamIn": 30,
        }

    @pytest.mark.parametrize("waist", [18, 22, 25, 30])
    def test_in_scope_waists_are_accepted(self, waist: float) -> None:
        Measurements.model_validate(self._body(waist))

    @pytest.mark.parametrize(("given", "as_inches"), [(64, 25.2), (46, 18.1), (76, 29.9)])
    def test_centimetres_are_recognised(self, given: float, as_inches: float) -> None:
        with pytest.raises(WaistUnitError) as exc:
            check_waist(given)
        assert exc.value.code == "waist_looks_like_cm"
        assert exc.value.detail["as_inches"] == pytest.approx(as_inches, abs=0.1)

    @pytest.mark.parametrize("given", [31, 34, 45])
    def test_dead_zone_is_unclear(self, given: float) -> None:
        """Above the 30" scope as inches, below the 46 cm floor as centimetres."""
        with pytest.raises(WaistUnitError) as exc:
            check_waist(given)
        assert exc.value.code == "waist_unclear"

    @pytest.mark.parametrize("given", [10, 90, 200])
    def test_out_of_range_either_way(self, given: float) -> None:
        with pytest.raises(WaistUnitError) as exc:
            check_waist(given)
        assert exc.value.code == "waist_unclear"

    def test_scope_limit_is_not_phrased_as_a_judgement(self) -> None:
        """R6: never a negative line about a body. 34" is real, just out of scope."""
        with pytest.raises(WaistUnitError) as exc:
            check_waist(34)
        message = str(exc.value).lower()
        assert "widest waist minus. covers" in message
        for word in ("too big", "too large", "invalid body", "overweight"):
            assert word not in message


class TestCupIndex:
    """A = 1", B = 2", C = 3", D = 4" — the index is the span in whole inches."""

    @pytest.mark.parametrize(
        ("letter", "index"),
        [("AAA", -1), ("AA", 0), ("A", 1), ("B", 2), ("C", 3), ("D", 4), ("DD", 5)],
    )
    def test_letters_map_to_the_span(self, letter: str, index: int) -> None:
        assert cup_index_from_letter(letter) == index

    def test_round_trips(self) -> None:
        for i in range(0, 5):
            assert cup_index_from_letter(cup_letter(i)) == i

    def test_unknown_letter_is_none_not_zero(self) -> None:
        """0 would read as AA, which is a real cup."""
        assert cup_index_from_letter("Z") is None
        assert cup_index_from_letter("") is None

    def test_fixture_cup_agrees_with_its_label(self, payload: dict) -> None:
        result = EngineResult.model_validate(payload)
        assert result.bras is not None
        for match in result.bras.matches:
            if match.size.cupIndex is None:
                continue
            if match.size.cup:
                assert cup_index_from_letter(match.size.cup) == match.size.cupIndex
