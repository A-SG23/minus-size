"""A named style is answered about, or the answer says it is not.

Found live 2026-12-23: "would the pacsun kaia jeans in the long fit me" was
answered with the figures of PacSun's 8.5-inch Low Rise, because the engine
represents a brand by its best-scoring style. The answer then said it had no
lengths measured for "this style", which read as the Kaia, whose lengths had
just been added.

The style names come from ``fixtures/engine_catalogue.json``, which
``src/engine/__tests__/fixture.test.ts`` records from the engine itself.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx
import pytest

from agent.schemas import ParsedRequest
from agent.sizing import style_note
from agent.tools.engine import BrandCatalogue, Measurements, call_engine

CATALOGUE = Path(__file__).parent / "fixtures" / "engine_catalogue.json"
RESPONSE = Path(__file__).parent / "fixtures" / "engine_response.json"

BODY = {
    "heightIn": 64.5,
    "underbustIn": 28,
    "bustIn": 30,
    "waistIn": 22,
    "hipIn": 30,
    "inseamIn": 31,
}


@pytest.fixture(scope="module")
def catalogue() -> BrandCatalogue:
    if not CATALOGUE.exists():  # pragma: no cover - guidance, not logic
        pytest.skip(f"{CATALOGUE} missing; run `npm test` to record it")
    return BrandCatalogue.model_validate(json.loads(CATALOGUE.read_text()))


class TestResolvingHerWordsOntoAStyle:
    def test_a_distinctive_name_finds_its_style(self, catalogue):
        assert catalogue.resolve_style("pacsun", "kaia") == "Kaia Ultimate Low Rise"
        assert catalogue.resolve_style("pacsun", "Casey") == "Casey Low Rise Baggy"

    def test_the_way_people_say_it_still_finds_it(self, catalogue):
        assert catalogue.resolve_style("pacsun", "the Casey") == "Casey Low Rise Baggy"
        assert catalogue.resolve_style("pacsun", "kaia jeans") == "Kaia Ultimate Low Rise"
        # "The" and "Jean" that belong to the name are matched as written first.
        assert catalogue.resolve_style("everlane", "the low-key jean") == "The Low-Key Jean"
        assert catalogue.resolve_style("aeropostale", "skater jorts") == "Super Low-Rise Skater Jorts"

    def test_case_spacing_and_hyphens_do_not_matter(self, catalogue):
        assert catalogue.resolve_style("everlane", "low key") == "The Low-Key Jean"
        assert catalogue.resolve_style("aeropostale", "super low rise") == "Super Low-Rise"

    def test_an_exact_name_beats_a_longer_one_that_contains_it(self, catalogue):
        # "Low Rise" is inside Kaia's and Casey's names too.
        assert catalogue.resolve_style("pacsun", "low rise") == "Low Rise"

    def test_words_that_fit_several_styles_resolve_to_none(self, catalogue):
        # All three Aeropostale styles are super low-rise; picking one is a guess.
        assert catalogue.resolve_style("aeropostale", "super low") is None
        assert catalogue.resolve_style("everlane", "way-high") is None

    def test_another_brands_style_is_not_this_brands(self, catalogue):
        assert catalogue.resolve_style("aeropostale", "kaia") is None

    def test_no_brand_or_no_styles_resolves_to_none(self, catalogue):
        assert catalogue.resolve_style(None, "kaia") is None
        assert catalogue.resolve_style("revice", "kaia") is None
        assert catalogue.resolve_style("pacsun", "") is None


class _FakeStructured:
    def __init__(self, answer: ParsedRequest, seen: list):
        self._answer = answer
        self._seen = seen

    async def ainvoke(self, messages):
        self._seen.append(messages)
        return self._answer


class _FakeModel:
    def __init__(self, answer: ParsedRequest, seen: list):
        self._answer = answer
        self._seen = seen

    def with_structured_output(self, _schema):
        return _FakeStructured(self._answer, self._seen)


def _parse(monkeypatch, catalogue, model_says: ParsedRequest, text: str = "will these fit"):
    from agent.nodes import parse as parse_mod

    seen: list = []

    async def fake_fetch_brands():
        return catalogue

    monkeypatch.setattr(parse_mod, "fetch_brands", fake_fetch_brands)
    monkeypatch.setattr(parse_mod, "_model", lambda: _FakeModel(model_says, seen))
    state = {"messages": [{"role": "user", "content": text}]}
    result = asyncio.run(parse_mod.parse_node(state))
    return result["request"], seen


class TestParseVerifiesTheStyle:
    def test_the_model_is_shown_each_brands_styles(self, monkeypatch, catalogue):
        _, seen = _parse(monkeypatch, catalogue, ParsedRequest())
        system = seen[0][0].content
        assert "pacsun (PacSun) — styles: Kaia Ultimate Low Rise | Low Rise" in system

    def test_an_exact_style_from_the_list_is_kept(self, monkeypatch, catalogue):
        request, _ = _parse(
            monkeypatch,
            catalogue,
            ParsedRequest(
                brand_id="pacsun",
                requested_style="kaia",
                style_name="Kaia Ultimate Low Rise",
            ),
        )
        assert request.style_name == "Kaia Ultimate Low Rise"

    def test_a_near_miss_from_the_model_is_resolved_in_code(self, monkeypatch, catalogue):
        request, _ = _parse(
            monkeypatch,
            catalogue,
            ParsedRequest(brand_id="pacsun", requested_style="Kaia", style_name="Kaia"),
        )
        assert request.style_name == "Kaia Ultimate Low Rise"

    def test_her_words_are_tried_when_the_model_gives_no_style(self, monkeypatch, catalogue):
        request, _ = _parse(
            monkeypatch, catalogue, ParsedRequest(brand_id="pacsun", requested_style="casey")
        )
        assert request.style_name == "Casey Low Rise Baggy"

    def test_an_invented_style_is_dropped(self, monkeypatch, catalogue):
        request, _ = _parse(
            monkeypatch,
            catalogue,
            ParsedRequest(
                brand_id="pacsun", requested_style="ultra flare", style_name="Ultra Flare Jean"
            ),
        )
        assert request.style_name is None
        assert request.requested_style == "ultra flare"

    def test_a_style_of_a_different_brand_is_dropped(self, monkeypatch, catalogue):
        request, _ = _parse(
            monkeypatch,
            catalogue,
            ParsedRequest(brand_id="aeropostale", style_name="Kaia Ultimate Low Rise"),
        )
        assert request.style_name is None


class TestTheEngineIsAskedAboutThatStyle:
    @staticmethod
    def _sent(**kwargs) -> dict:
        captured: dict = {}

        def handle(request: httpx.Request) -> httpx.Response:
            captured.update(json.loads(request.content))
            return httpx.Response(200, json=json.loads(RESPONSE.read_text()))

        async def go():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                await call_engine(Measurements(**BODY), client=client, **kwargs)

        asyncio.run(go())
        return captured

    def test_the_style_goes_with_the_brand(self):
        sent = self._sent(brand_id="pacsun", style_name="Kaia Ultimate Low Rise")
        assert sent["brandId"] == "pacsun"
        assert sent["styleName"] == "Kaia Ultimate Low Rise"

    def test_no_style_without_a_brand(self):
        # The engine refuses a style on its own, so it is never sent alone.
        assert "styleName" not in self._sent(style_name="Kaia Ultimate Low Rise")

    def test_no_style_named_sends_none(self):
        assert "styleName" not in self._sent(brand_id="pacsun")


class TestTheAnswerOwnsUpToADifferentStyle:
    def test_silent_when_the_answer_is_about_the_style_she_named(self):
        assert style_note("kaia", "Kaia Ultimate Low Rise", "Kaia Ultimate Low Rise", "PacSun") is None

    def test_silent_when_she_named_no_style(self):
        assert style_note(None, None, "Kaia Ultimate Low Rise", "PacSun") is None

    def test_silent_when_the_brand_has_no_measured_styles(self):
        # Revice and every bra: nothing to choose among, and the chart row
        # already says the rise is graded.
        assert style_note("baggy", None, None, "Revice") is None

    def test_silent_when_her_words_fit_the_style_answered(self):
        # Found live: "Aeropostale super-low jeans 000L" left the style
        # unresolved (three styles are super low-rise), and the answer, about
        # the Super Low-Rise, opened by saying it could not match "super-low".
        assert style_note("super-low", None, "Super Low-Rise", "Aeropostale") is None
        assert style_note("super-low jeans", None, "Super Low-Rise", "Aeropostale") is None

    def test_names_the_style_answered_when_hers_matched_none(self):
        note = style_note("ultra flare", None, "Kaia Ultimate Low Rise", "PacSun")
        assert note == (
            "I can't match “ultra flare” to a single PacSun style I have measured, "
            "so this is for their Kaia Ultimate Low Rise, the one of theirs that fits you best."
        )

    def test_the_recommendation_leads_with_the_style_then_the_size(self):
        from agent.nodes.recommend import _join_notes

        assert _join_notes("Style.", None, "Size.") == "Style. Size."
        assert _join_notes(None, None) is None


class TestAReasonCarriesNoCopiedLabel:
    # Found live again 2026-12-23, despite the prompt's bad example.
    def test_a_copied_caution_label_is_dropped(self):
        from agent.nodes.recommend import _clean_reason

        assert _clean_reason(
            "Caution: drafted for 2.0 inches more hip drop than you have."
        ) == "Drafted for 2.0 inches more hip drop than you have."
        assert _clean_reason("note:  the rise is graded") == "The rise is graded"

    def test_a_reason_that_merely_mentions_a_caution_is_left_alone(self):
        from agent.nodes.recommend import _clean_reason

        text = "Their chart gives a 22.5-inch waist, so treat the gap caution lightly."
        assert _clean_reason(text) == text


class TestAReasonIsNotSaidTwice:
    def test_a_restatement_with_no_new_figure_is_dropped(self):
        from agent.nodes.recommend import _drop_repeats

        reasons = [
            'Their 32AA is drafted for a 32" bust, 2.0" fuller than your 30" bust.',
            'Your rib cage is 28" and their band stretches to a 28" underbust.',
            'Their closest size is drafted for a 32" bust, 2.0" fuller than yours.',
        ]
        assert _drop_repeats(reasons) == reasons[:2]

    def test_a_reason_with_a_new_figure_stays(self):
        from agent.nodes.recommend import _drop_repeats

        reasons = [
            "Their chart gives a 22.5-inch waist against your 22-inch waist.",
            "Their chart gives a 32.5-inch hip against your 30-inch hip.",
        ]
        assert _drop_repeats(reasons) == reasons

    def test_reasons_that_share_a_figure_but_say_different_things_stay(self):
        from agent.nodes.recommend import _drop_repeats

        reasons = [
            "The 31-inch regular inseam matches your 31-inch inseam outright.",
            "Sold in a 31-inch short too.",
        ]
        assert _drop_repeats(reasons) == reasons

    def test_a_reason_without_figures_is_never_dropped(self):
        from agent.nodes.recommend import _drop_repeats

        reasons = ["Fits a shallow breast.", "Fits a shallow breast well."]
        assert _drop_repeats(reasons) == reasons
