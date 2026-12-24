"""Phase 2: the graph's shape, its routing, and the guards on the model.

Nothing here calls Gemini or Postgres. What is being tested is the logic that
decides when to ask, when to search, and what the model is allowed to produce —
all of which is deterministic and worth pinning, because every one of these is a
rule from the PRD rather than an implementation detail.
"""

from __future__ import annotations

import asyncio

import pytest

from agent.config import MAX_CLARIFYING_QUESTIONS
from agent.graph import (
    build_graph,
    compile_graph,
    route_after_ask,
    route_after_engine,
    route_before_recommend,
)
from agent.nodes.ask import next_question
from agent.nodes.engine import CLOSE_CALL_MARGIN, _is_close_call
from agent.nodes.profile import has_required_measurements
from agent.nodes.recommend import describe_alteration
from agent.nodes.retrieve import retrieval_reason
from agent.schemas import ModelAnswer, ParsedRequest, Recommendation, Source
from agent.state import new_state


def state(**overrides):
    s = new_state("test-thread")
    s.update(overrides)
    return s


def match(label: str, score: float, brand: str = "aeropostale", **extra):
    return {"size": {"label": label}, "score": score, "brand": {"id": brand}, **extra}


# -- graph shape ------------------------------------------------------------


def test_graph_compiles_with_the_six_nodes() -> None:
    graph = asyncio.run(compile_graph())
    nodes = set(graph.get_graph().nodes)
    assert {"parse", "profile", "engine", "ask", "retrieve", "recommend"} <= nodes


def test_the_engine_always_runs_before_any_decision() -> None:
    """The PRD's first rule: the sizing engine always runs first.

    So nothing conditional may sit between START and engine — parse and profile
    only gather inputs.
    """
    builder = build_graph()
    edges = {(e.source, e.target) for e in builder.compile().get_graph().edges}
    assert ("__start__", "parse") in edges
    assert ("parse", "profile") in edges
    assert ("profile", "engine") in edges


def test_retrieve_and_ask_are_both_reachable_and_skippable() -> None:
    graph = asyncio.run(compile_graph())
    edges = {(e.source, e.target) for e in graph.get_graph().edges}
    # Conditional: the engine can go to any of the three.
    assert ("engine", "ask") in edges
    assert ("engine", "retrieve") in edges
    assert ("engine", "recommend") in edges


# -- decision 1: ask or carry on --------------------------------------------


def test_an_engine_error_goes_straight_to_the_answer() -> None:
    """No ranking means nothing to clarify. Explaining the gap is the answer."""
    assert route_after_engine(state(engine_error="unknown brandId")) == "recommend"


def test_a_bra_request_with_no_qualitative_fields_asks() -> None:
    assert route_after_engine(state(request=ParsedRequest(category="bra"))) == "ask"


def test_a_clear_bottoms_result_goes_straight_to_the_answer() -> None:
    s = state(
        request=ParsedRequest(category="bottoms", fabric_stretch="none", fit_intent="fitted"),
        is_close_call=False,
    )
    assert route_after_engine(s) == "recommend"


# -- the R5 cap -------------------------------------------------------------


def test_the_question_cap_is_enforced_by_routing_not_by_the_prompt() -> None:
    """A model cannot be trusted to count. The router can."""
    s = state(request=ParsedRequest(category="bra"), questions_asked=MAX_CLARIFYING_QUESTIONS)
    assert next_question(s) is None
    assert route_after_engine(s) != "ask"


def test_the_ask_loop_terminates_at_the_cap() -> None:
    """engine -> ask -> engine -> ask -> ... must be bounded.

    Simulated with the worst case: an answer that fills nothing in, so the gap
    that triggered the question is still there on the next pass.
    """
    s = state(request=ParsedRequest(category="bra"))
    asks = 0
    for _ in range(10):
        if route_after_engine(s) != "ask":
            break
        asks += 1
        s["questions_asked"] = asks  # the ask node's only durable effect here
    assert asks == MAX_CLARIFYING_QUESTIONS


# -- decision 3: retrieval is conditional -----------------------------------


@pytest.mark.parametrize(
    ("label", "built", "expected"),
    [
        ("bras are quirky", {"request": ParsedRequest(category="bra")}, "quirky_category"),
        (
            "close call",
            {"request": ParsedRequest(category="bottoms"), "is_close_call": True},
            "close_call",
        ),
        ("unknown brand", {"request": ParsedRequest(unknown_brand=True)}, "unknown_brand"),
        (
            "clear winner",
            {"request": ParsedRequest(category="bottoms"), "is_close_call": False},
            "none",
        ),
    ],
)
def test_retrieval_reason(label: str, built: dict, expected: str) -> None:
    assert retrieval_reason(state(**built)) == expected


def test_a_clear_winner_skips_retrieval_entirely() -> None:
    """R3: notes are fetched only when the engine cannot pick a clear winner."""
    s = state(request=ParsedRequest(category="bottoms"), is_close_call=False)
    assert route_before_recommend(s) == "recommend"


def test_a_close_call_retrieves() -> None:
    s = state(request=ParsedRequest(category="bottoms"), is_close_call=True)
    assert route_before_recommend(s) == "retrieve"


# -- close-call detection ---------------------------------------------------


def test_close_call_uses_the_engines_hundred_point_scale() -> None:
    assert _is_close_call([match("00", 90), match("0", 90 - CLOSE_CALL_MARGIN + 0.5)]) is True
    assert _is_close_call([match("00", 90), match("0", 90 - CLOSE_CALL_MARGIN - 0.5)]) is False


def test_the_same_label_twice_is_not_a_close_call() -> None:
    """Two brands whose size 0 both fit is not an ambiguity to resolve.

    Without this, nearly every unfiltered query looks close and retrieval runs
    on every request, which is exactly what R3's conditionality exists to avoid.
    """
    matches = [match("0", 90, "pacsun"), match("0", 90, "aeropostale")]
    assert _is_close_call(matches) is False


# -- the bra pair -----------------------------------------------------------


def test_the_two_bra_fields_are_asked_as_one_question() -> None:
    """Measured, not assumed: with body_1's six numbers the engine says 30A;
    with bandFit alone 32AA; with breastFootprint alone 30B; with both the 32A
    the wearer owns. So one field without the other is worse than neither, and
    they cannot be split across two turns.
    """
    question = next_question(state(request=ParsedRequest(category="bra")))
    assert question is not None
    assert set(question.fields) == {"bandFit", "breastFootprint"}


def test_the_bra_question_is_not_asked_once_both_are_known() -> None:
    s = state(
        request=ParsedRequest(category="bra"),
        measurements={"bandFit": "relaxed", "breastFootprint": "large"},
    )
    assert next_question(s) is None


# -- guard 2: the alteration is the engine's number -------------------------


@pytest.mark.parametrize(
    ("hem_in", "expected"),
    [
        (None, None),
        (0.0, None),
        (0.4, None),  # below what a tailor would charge for
        (0.5, "hem half an inch"),
        (1.0, "hem 1 inch"),
        (2.0, "hem 2 inches"),
        (2.3, "hem 2.5 inches"),
    ],
)
def test_alteration_wording(hem_in: float | None, expected: str | None) -> None:
    assert describe_alteration(hem_in) == expected


# -- schema guards ----------------------------------------------------------


def test_a_recommendation_cannot_be_reasonless() -> None:
    with pytest.raises(ValueError):
        Recommendation(size="00", confidence="high", reasons=[])


def test_whitespace_reasons_do_not_count_as_reasons() -> None:
    with pytest.raises(ValueError):
        Recommendation(size="00", confidence="high", reasons=["  ", ""])


def test_the_model_answer_cannot_carry_an_alteration() -> None:
    """The model explains; it does not write numbers.

    `extra="forbid"` is what enforces that, so a prompt change that starts
    asking for an alteration fails here instead of shipping one the engine
    never computed.
    """
    with pytest.raises(ValueError):
        ModelAnswer(
            size="00",
            confidence="high",
            reasons=["fits"],
            alteration="hem 4 inches",  # type: ignore[call-arg]
        )


def test_a_source_must_have_a_label() -> None:
    """R3: an uncitable note is not usable in an answer."""
    with pytest.raises(ValueError):
        Source(url="https://example.com")  # type: ignore[call-arg]


# -- profile ----------------------------------------------------------------


def test_partial_measurements_do_not_count_as_a_profile() -> None:
    assert has_required_measurements({"waistIn": 22}) is False
    assert has_required_measurements(None) is False
    assert (
        has_required_measurements(
            {
                "heightIn": 64.5,
                "underbustIn": 28,
                "bustIn": 30,
                "waistIn": 22,
                "hipIn": 30,
                "inseamIn": 31,
            }
        )
        is True
    )


# -- decision 2 -------------------------------------------------------------


def test_an_answered_question_re_runs_the_engine() -> None:
    """Otherwise the question was decorative: the ranking it would change is
    never recomputed."""
    assert route_after_ask(state(questions_asked=1)) == "engine"


# -- the model is given facts, not just labels ------------------------------


def _engine_result_with_cautions() -> dict:
    return {
        "bottoms": {
            "matches": [
                {
                    "brand": {"id": "aeropostale"},
                    "size": {"label": "000", "waistIn": 22.5, "hipIn": 32.5},
                    "score": 90,
                    "waistGapIn": 0.5,
                    "riseSits": "just above your hip",
                    "bestInseam": 31,
                    "chartEstimated": True,
                    "reasons": ["Sells a 31\" inseam, within half an inch of yours"],
                    "cautions": ["Drafted for 2.0\" more hip drop than you have"],
                }
            ]
        }
    }


def test_the_model_is_given_the_engines_numbers_not_just_size_labels() -> None:
    """Without the facts the model can only restate the answer.

    Measured: with labels alone it produced "size 000 is the recommended match
    for your measurements", which is the answer wearing a reason's clothes. The
    engine already computes the waist gap, the rise, the inseam and its own
    cautions, so the fix was to pass them.
    """
    from agent.nodes.recommend import _options_block

    block = _options_block(state(engine_result=_engine_result_with_cautions()), ["000"])
    assert "22.5" in block
    assert "just above your hip" in block
    assert "31" in block


def test_the_gap_is_stated_as_a_prediction_not_as_distance_from_her_waist() -> None:
    """A low band does not sit at her waist, so "off your waist" was wrong.

    Found live: a Revice answer said the waistband stood 2 inches off her body.
    The engine's gap is now scaled for where the band sits, and arrives as an
    unrounded figure like 0.4186.
    """
    from agent.nodes.recommend import _options_block

    result = _engine_result_with_cautions()
    match = result["bottoms"]["matches"][0]

    match["waistGapIn"] = 0.41857
    block = _options_block(state(engine_result=result), ["000"])
    assert 'predicted back-waistband gap 0.4"' in block
    assert "off your waist" not in block
    assert "0.41857" not in block

    match["waistGapIn"] = 0.0
    assert "gap" not in _options_block(state(engine_result=result), ["000"]).split("caution")[0]

    match["waistGapIn"] = -1.31
    assert 'bind at the hip 1.3"' in _options_block(state(engine_result=result), ["000"])


def test_cautions_reach_the_model_rather_than_being_filtered_out() -> None:
    """A back waistband gap is worth knowing before buying.

    Dropping cautions to sound confident is the single fastest way to lose a
    shopper's trust, so they are passed through and the prompt asks for them to
    be said out loud when they affect the decision.
    """
    from agent.nodes.recommend import _options_block

    block = _options_block(state(engine_result=_engine_result_with_cautions()), ["000"])
    assert "caution:" in block
    assert "hip drop" in block


def test_an_estimated_chart_row_is_flagged_to_the_model() -> None:
    """An estimated row should pull confidence down, so the model has to know."""
    from agent.nodes.recommend import _options_block

    block = _options_block(state(engine_result=_engine_result_with_cautions()), ["000"])
    assert "estimated" in block


def test_a_size_with_no_engine_detail_still_renders() -> None:
    from agent.nodes.recommend import _options_block

    assert "no further detail" in _options_block(state(engine_result={}), ["00"])


# -- a single ranked size is the engine being certain -----------------------


def test_one_ranked_size_is_not_worth_a_question() -> None:
    """Found in the first live run: the graph asked about fabric stretch when
    the engine had returned exactly one size. There was nothing an answer could
    switch to, so the question cost a turn and changed nothing.
    """
    s = state(request=ParsedRequest(category="bottoms"), ranked_sizes=["000"])
    assert next_question(s) is None
    assert route_after_engine(s) != "ask"


def test_two_ranked_sizes_is_worth_a_question() -> None:
    s = state(request=ParsedRequest(category="bottoms"), ranked_sizes=["000", "00"])
    assert next_question(s) is not None


def test_the_bra_pair_is_asked_even_with_one_ranked_size() -> None:
    """The exception: these two change which sizes get ranked at all, rather
    than choosing among the ones that were."""
    s = state(request=ParsedRequest(category="bra"), ranked_sizes=["30A"])
    question = next_question(s)
    assert question is not None
    assert set(question.fields) == {"bandFit", "breastFootprint"}


# -- an unknown brand is never answered from other brands' charts -----------


def test_an_unknown_brand_produces_no_ranking() -> None:
    """The first failure the PRD's risk table names.

    Found live: "thinking about Revice jeans" parsed to unknown_brand=True with
    brand_id=None, and the engine was then called with no brand filter, which
    ranks every brand it knows. That reads as a ranking for Revice and is not
    one. With nothing to choose from, the agent says so instead. Revice has a
    chart now (2026-12-23), so Daze stands in for a brand with none.
    """
    import asyncio

    from agent.nodes.engine import engine_node

    s = state(
        request=ParsedRequest(brand_name="Daze", category="bottoms", unknown_brand=True),
        measurements={
            "heightIn": 64.5,
            "underbustIn": 28,
            "bustIn": 30,
            "waistIn": 22,
            "hipIn": 30,
            "inseamIn": 31,
        },
    )
    result = asyncio.run(engine_node(s))
    assert result["ranked_sizes"] == []
    assert "Daze" in result["engine_error"]


def test_no_ranking_means_the_router_goes_straight_to_the_answer() -> None:
    s = state(engine_error="no size chart for Daze", ranked_sizes=[])
    assert route_after_engine(s) == "recommend"


# -- answers go to whichever object owns the field --------------------------


def test_a_request_field_does_not_get_merged_into_measurements() -> None:
    """Found by a crash. `fabric_stretch` is part of the request, not a
    measurement, and Measurements forbids extra fields — so merging every
    answer into measurements blew up inside the engine node, one hop from where
    the answer came in.
    """
    from agent.nodes.ask import _route_answer

    routed = _route_answer(state(), {"fabric_stretch": "some"})
    assert "measurements" not in routed
    assert routed["request"].fabric_stretch == "some"


def test_a_measurement_answer_merges_into_measurements() -> None:
    from agent.nodes.ask import _route_answer

    routed = _route_answer(state(measurements={"waistIn": 22}), {"bandFit": "relaxed"})
    assert routed["measurements"] == {"waistIn": 22, "bandFit": "relaxed"}


def test_one_answer_can_fill_both_objects() -> None:
    """The bra question spans both: bandFit is a measurement, and a fit intent
    answered alongside it is part of the request."""
    from agent.nodes.ask import _route_answer

    routed = _route_answer(state(), {"bandFit": "relaxed", "fit_intent": "fitted"})
    assert routed["measurements"]["bandFit"] == "relaxed"
    assert routed["request"].fit_intent == "fitted"


def test_an_unrecognised_answer_field_is_dropped_not_forwarded() -> None:
    from agent.nodes.ask import _route_answer

    assert _route_answer(state(), {"nonsense": 1}) == {}


# -- checkpoint round-trip --------------------------------------------------


def test_state_models_survive_a_checkpoint_round_trip() -> None:
    """LangGraph warns on deserializing a type it was not told about, and will
    refuse in a later version. These are the types the graph actually stores."""
    from agent.checkpointer import serde

    serializer = serde()
    original = ParsedRequest(brand_id="artclass", category="bra", fabric_stretch="some")
    restored = serializer.loads_typed(serializer.dumps_typed(original))
    assert isinstance(restored, ParsedRequest)
    assert restored.brand_id == "artclass"
    assert restored.fabric_stretch == "some"


# -- the request and the corpus speak different dialects --------------------


def test_the_request_category_is_translated_for_the_corpus() -> None:
    """The engine says "bottoms"; a fit note is tagged "pants".

    Filtering on the request's own word matched nothing. That was invisible
    while the corpus was empty and became a silent zero-result the moment real
    notes existed — retrieval fired, found nothing, and the answer fell back to
    a graded estimate with a measured note sitting unused in the database.
    """
    from agent.nodes.retrieve import CATEGORY_IN_CORPUS

    assert CATEGORY_IN_CORPUS["bottoms"] == "pants"
    assert CATEGORY_IN_CORPUS["bra"] == "bra"
    # "both" has no single corpus category, so it must not be filtered at all.
    assert CATEGORY_IN_CORPUS.get("both") is None


def test_an_estimated_chart_row_triggers_retrieval() -> None:
    """The most common trigger for a petite frame, and the one that matters
    most: when the brand does not publish a waist and hip for the size being
    recommended, a measured garment note is the only real evidence there is."""
    s = state(
        request=ParsedRequest(category="bottoms", brand_id="pacsun", fabric_stretch="none"),
        is_close_call=False,
        chart_estimated=True,
    )
    assert retrieval_reason(s) == "chart_estimated"
    assert route_before_recommend(s) == "retrieve"


class TestBodyAndGarmentAreKeptApart:
    """A garment number described as the shopper's body is the worst failure here.

    Found live: asked about the PacSun Kaia, the model answered "a comfortable
    fit for your 23-inch waist". 23" is what size 22 is drafted for; her waist is
    22". The model had never been given her measurements, so the only waist in
    front of it was the garment's.
    """

    def test_her_measurements_reach_the_model(self):
        from agent.nodes.recommend import _body_block

        block = _body_block({"measurements": {"waistIn": 22, "hipIn": 30, "underbustIn": 28}})

        assert 'waist 22"' in block
        assert 'hip 30"' in block
        assert 'rib cage 28"' in block

    def test_an_unnamed_measurement_is_left_out_rather_than_shown_raw(self):
        from agent.nodes.recommend import _body_block

        block = _body_block({"measurements": {"waistIn": 22, "armscyeIn": 11.5}})

        # Better one fewer fact than "armscyeIn 11.5" in a reason.
        assert "armscye" not in block
        assert 'waist 22"' in block

    def test_no_measurements_means_no_block_at_all(self):
        from agent.nodes.recommend import _body_block

        assert _body_block({}) == ""
        assert _body_block({"measurements": {"bandFit": "relaxed"}}) == ""

    def test_the_prompt_says_whose_number_is_whose(self):
        from agent.prompts.recommend import BODY_HEADER, RECOMMEND_SYSTEM

        assert "HERS" in BODY_HEADER
        assert "GARMENT" in RECOMMEND_SYSTEM
        # The arithmetic ban matters as much as the labelling: the same answer
        # also claimed "2.5 inches more hip drop" from a 33.5" vs 30" gap.
        assert "subtract" in RECOMMEND_SYSTEM


class TestTheRecommendationAccountsForTheSizeSheNamed:
    def test_the_brands_own_label_list_is_what_gets_compared(self):
        from agent.nodes.recommend import _available_labels
        from agent.schemas import ParsedRequest

        state = {
            "request": ParsedRequest(brand_id="aeropostale"),
            "engine_result": {
                "bottoms": {
                    "matches": [
                        {
                            "brand": {"id": "aeropostale", "sizeLabels": ["000R", "00R", "0R"]},
                            "size": {"label": "000R"},
                        }
                    ]
                }
            },
        }

        assert _available_labels(state, ["000R"]) == ["000R", "00R", "0R"]

    def test_a_bra_match_falls_back_to_the_ranking_rather_than_inventing_labels(self):
        from agent.nodes.recommend import _available_labels
        from agent.schemas import ParsedRequest

        # Bra matches carry no sizeLabels. Narrower is fine; made up is not.
        state = {
            "request": ParsedRequest(brand_id="artclass"),
            "engine_result": {
                "bras": {"matches": [{"brand": {"id": "artclass"}, "size": {"label": "32A"}}]}
            },
        }

        assert _available_labels(state, ["32A", "32AA"]) == ["32A", "32AA"]

    def test_the_note_survives_onto_the_recommendation(self):
        from agent.schemas import Recommendation
        from agent.sizing import reconcile

        note = reconcile("000L", "000R", ["000R", "00R"])
        recommendation = Recommendation(
            size="000R", confidence="medium", reasons=["because"], size_note=note
        )

        assert recommendation.size_note is not None
        assert "000L" in recommendation.size_note

    def test_no_named_size_leaves_the_field_empty(self):
        from agent.schemas import Recommendation

        assert Recommendation(size="000R", confidence="high", reasons=["x"]).size_note is None

    def test_the_parse_prompt_forbids_normalising_the_label(self):
        from agent.prompts.parse import PARSE_SYSTEM

        # "000L" must not come back as "000" or be corrected to "000R".
        assert "requested_size" in PARSE_SYSTEM
        assert "length letter" in PARSE_SYSTEM


class TestAMeasuredGarmentAlwaysReachesTheAnswer:
    """Once Aeropostale's chart published the 000, `chart_estimated` stopped
    firing for it, and the measured 000R pair — the benchmark garment — would
    have stopped being retrieved. A named brand now always searches."""

    def test_a_named_brand_with_a_published_row_still_retrieves(self):
        from agent.nodes.retrieve import retrieval_reason
        from agent.schemas import ParsedRequest

        state = {
            "request": ParsedRequest(brand_id="aeropostale", category="bottoms"),
            "chart_estimated": False,
            "is_close_call": False,
        }
        assert retrieval_reason(state) == "named_brand"

    def test_no_brand_and_a_clear_answer_still_skips(self):
        from agent.nodes.retrieve import retrieval_reason
        from agent.schemas import ParsedRequest

        state = {"request": ParsedRequest(category="bottoms"), "chart_estimated": False}
        assert retrieval_reason(state) == "none"

    def test_the_older_triggers_keep_their_names(self):
        # The reason is recorded in every trace; renaming one would orphan old
        # traces from new ones.
        from agent.nodes.retrieve import retrieval_reason
        from agent.schemas import ParsedRequest

        estimated = {"request": ParsedRequest(brand_id="pacsun"), "chart_estimated": True}
        assert retrieval_reason(estimated) == "chart_estimated"


class TestTheRecommendationNamesTheLengthToBuy:
    @staticmethod
    def _state(best_inseam: float, label: str = "000R") -> dict:
        from agent.schemas import ParsedRequest

        return {
            "request": ParsedRequest(brand_id="aeropostale", requested_size="000L"),
            "measurements": {"inseamIn": 31},
            "engine_result": {
                "bottoms": {
                    "matches": [
                        {
                            "brand": {"id": "aeropostale", "sizeLabels": ["000R", "00R"]},
                            "size": {"label": label, "waistIn": 22.5, "hipIn": 32.5},
                            "bestInseam": best_inseam,
                            "style": {"name": "Super Low-Rise", "lengths": {"S": 29, "R": 31, "L": 33}},
                        }
                    ]
                }
            },
        }

    def test_the_chart_row_is_labelled_as_the_tag_reads(self):
        from agent.nodes.recommend import _chart_row

        assert _chart_row(self._state(29))["label"] == "000S"
        assert _chart_row(self._state(31))["label"] == "000R"

    def test_relabelling_changes_no_figure_on_the_row(self):
        from agent.nodes.recommend import _chart_row

        row = _chart_row(self._state(29))
        assert row["waistIn"] == 22.5 and row["hipIn"] == 32.5

    def test_the_engine_row_itself_is_not_mutated(self):
        from agent.nodes.recommend import _chart_row

        state = self._state(29)
        _chart_row(state)
        assert state["engine_result"]["bottoms"]["matches"][0]["size"]["label"] == "000R"

    def test_the_options_block_finds_a_short_picks_facts(self):
        from agent.nodes.recommend import _options_block

        block = _options_block(self._state(29), ["000S"])
        assert "000S" in block
        assert 'waist 22.5"' in block

    def test_the_hint_names_a_length_asked_for_in_words(self):
        from agent.nodes.recommend import _asked_hint
        from agent.schemas import ParsedRequest

        hint = _asked_hint(ParsedRequest(requested_size="22", requested_length="long"))
        assert "size 22 in the long length" in hint
        assert _asked_hint(ParsedRequest()) == ""
