"""The size and length she named must survive the answer.

Found live: asked "will Aeropostale super-low jeans 000L fit perfectly on me?",
the agent answered 000R and said nothing about the swap. Then, with the wearer's
lengths recorded (regular 31", long 33"), the honest answer became possible:
same waist, two inches more leg, which on a 31" inseam means a hem.
"""

from __future__ import annotations

import re

from agent.sizing import (
    LENGTH_NAMES,
    length_letter_for,
    match_label,
    purchasable_label,
    reconcile,
    split_length,
)

AERO = ["000R", "00R", "0R", "2R", "4R", "6R", "8R", "10R", "12R"]
PACSUN = ["22", "23", "24", "25", "26"]

#: As recorded in src/data/bottomBrands.ts on 2026-12-23.
AERO_LENGTHS = {"S": 29, "R": 31, "L": 33}
KAIA_LENGTHS = {"S": 31, "R": 33.25, "L": 35}


class TestSplittingALengthLetterOffALabel:
    def test_a_length_letter_comes_off_a_numeric_waist(self):
        assert split_length("000L") == ("000", "L")
        assert split_length("00R") == ("00", "R")
        assert split_length("12S") == ("12", "S")

    def test_lowercase_is_the_same_label(self):
        assert split_length("000l") == ("000", "L")

    def test_a_plain_numeric_label_has_no_length(self):
        assert split_length("22") == ("22", None)

    def test_a_bra_label_is_left_alone(self):
        assert split_length("32A") == ("32A", None)
        assert split_length("34DD") == ("34DD", None)

    def test_a_bare_letter_is_not_a_length_suffix(self):
        assert split_length("S") == ("S", None)
        assert split_length("L") == ("L", None)


class TestNamingTheLengthTheEngineChose:
    def test_an_inseam_is_named_from_the_styles_own_lengths(self):
        assert length_letter_for(31, AERO_LENGTHS) == "R"
        assert length_letter_for(29, AERO_LENGTHS) == "S"
        assert length_letter_for(33.25, KAIA_LENGTHS) == "R"

    def test_an_unnamed_inseam_stays_unnamed(self):
        assert length_letter_for(30, AERO_LENGTHS) is None
        assert length_letter_for(31, None) is None
        assert length_letter_for(None, AERO_LENGTHS) is None

    def test_a_short_pick_is_printed_as_the_short(self):
        # A 27" inseam on the super low-rise gets the 29" short. Printing 000R
        # would send her to buy a jean four inches too long.
        assert purchasable_label("000R", "S") == "000S"
        assert purchasable_label("000R", "L") == "000L"
        assert purchasable_label("000R", "R") == "000R"

    def test_a_brand_with_no_letter_in_its_labels_is_left_alone(self):
        assert purchasable_label("22", "S") == "22"

    def test_the_label_comes_from_the_matchs_own_inseam(self):
        match = {
            "size": {"label": "000R"},
            "bestInseam": 29,
            "style": {"lengths": AERO_LENGTHS},
        }
        assert match_label(match) == "000S"

    def test_a_match_without_lengths_keeps_the_engines_label(self):
        assert match_label({"size": {"label": "000R"}, "bestInseam": 15.5, "style": {}}) == "000R"
        assert match_label({"size": {"label": "32A"}}) == "32A"


class TestWhenThereIsNothingToReconcile:
    def test_naming_nothing_says_nothing(self):
        assert reconcile(None, "000R", AERO) is None
        assert reconcile("   ", "000R", AERO) is None

    def test_getting_the_size_she_named_says_nothing(self):
        assert reconcile("000R", "000R", AERO, lengths=AERO_LENGTHS) is None

    def test_case_and_padding_do_not_invent_a_mismatch(self):
        assert reconcile(" 000r ", "000R", AERO) is None

    def test_naming_the_length_she_is_getting_says_nothing(self):
        assert reconcile("22", "22", PACSUN, requested_length="short", lengths=KAIA_LENGTHS, chosen_inseam=31) is None


class TestTheLengthCase:
    """The live failure, now with the lengths to answer it."""

    def test_000l_is_the_same_waist_with_two_more_inches_of_leg(self):
        note = reconcile(
            "000L", "000R", AERO, lengths=AERO_LENGTHS, chosen_inseam=31, wearer_inseam=31
        )

        assert note is not None
        assert "same waist" in note
        assert "33-inch inseam" in note
        assert "2 inches long" in note
        assert "hemming" in note
        assert "The regular, at 31 inches, is the closer match." in note

    def test_a_short_that_ends_above_her_ankle_says_so(self):
        note = reconcile(
            "000S", "000R", AERO, lengths=AERO_LENGTHS, chosen_inseam=31, wearer_inseam=31
        )

        assert note is not None
        assert "29-inch inseam" in note
        assert "2 inches short" in note

    def test_a_length_named_in_words_works_on_a_brand_that_prints_no_letter(self):
        # PacSun labels "22" and picks the length at checkout.
        note = reconcile(
            "22",
            "22",
            PACSUN,
            requested_length="long",
            lengths=KAIA_LENGTHS,
            chosen_inseam=31,
            wearer_inseam=31,
        )

        assert note is not None
        assert note.startswith("You asked about the long.")
        assert "35-inch inseam" in note
        assert "4 inches long" in note
        assert "The short, at 31 inches" in note
        # No "same waist" lecture: she named no letter, so there is no confusion
        # between a length and a size to clear up.
        assert "same waist" not in note

    def test_a_length_alone_with_no_size_still_reconciles(self):
        note = reconcile(
            None, "22", PACSUN, requested_length="regular", lengths=KAIA_LENGTHS,
            chosen_inseam=31, wearer_inseam=31,
        )

        assert note is not None
        assert "33.25-inch inseam" in note

    def test_a_length_nobody_measured_is_admitted_not_guessed(self):
        note = reconcile("000L", "000R", AERO, chosen_inseam=15.5, wearer_inseam=31)

        assert note is not None
        assert "do not have this style's lengths measured" in note
        assert "15.5-inch inseam" in note

    def test_a_label_list_never_counts_as_a_measurement(self):
        # Seeing "000L" in a label list proves a long exists, not how long it is.
        # The old fallback claimed it was "measured" and then could not size it.
        note = reconcile("000L", "000R", AERO + ["000L"], chosen_inseam=31, wearer_inseam=31)

        assert note is not None
        assert "do not have this style's lengths measured" in note

    def test_a_style_missing_only_the_asked_length_names_what_it_has(self):
        note = reconcile(
            "000L", "000R", AERO, lengths={"R": 31}, chosen_inseam=31, wearer_inseam=31
        )

        assert note is not None
        assert "only the regular length measured" in note


class TestTheOtherMismatches:
    def test_a_stocked_size_she_named_is_answered_as_a_preference(self):
        note = reconcile("24", "22", PACSUN)

        assert note is not None
        assert "24" in note and "22" in note
        assert "not a label" not in note

    def test_a_label_the_brand_does_not_carry_is_said_plainly(self):
        note = reconcile("18", "22", PACSUN)

        assert note is not None
        assert "not a label I have for this brand" in note

    def test_a_different_aeropostale_size_compares_waists_not_lengths(self):
        # 00L is a size she could buy (the 00 exists); the waist is what differs.
        note = reconcile("00L", "000R", AERO, lengths=AERO_LENGTHS)

        assert note is not None
        assert "pointing you at 000R instead" in note

    def test_a_bra_size_mismatch_still_reconciles(self):
        note = reconcile("34AA", "32A", ["32A", "32AA", "34A"])

        assert note is not None
        assert "34AA" in note and "32A" in note


class TestItNeverInventsAMeasurement:
    def test_every_number_in_a_note_was_given_or_is_the_gap_between_two_given(self):
        # The only arithmetic allowed is inseam minus hers, the same subtraction
        # the engine makes for hemIn. Any other figure would be one nobody gave.
        cases = [
            (("000L", "000R", AERO), dict(lengths=AERO_LENGTHS, chosen_inseam=31, wearer_inseam=31)),
            (("000S", "000R", AERO), dict(lengths=AERO_LENGTHS, chosen_inseam=31, wearer_inseam=31)),
            (("22", "22", PACSUN), dict(requested_length="long", lengths=KAIA_LENGTHS, chosen_inseam=31, wearer_inseam=31)),
        ]
        for args, kwargs in cases:
            note = reconcile(*args, **kwargs)
            assert note is not None
            given = {float(v) for v in kwargs["lengths"].values()} | {31.0}
            allowed = given | {abs(a - b) for a in given for b in given}
            # Every figure stated in inches ("33-inch", "2 inches", "your 31").
            figures = re.findall(r"(\d+(?:\.\d+)?)(?:-inch| inch)", note)
            figures += re.findall(r"your (\d+(?:\.\d+)?)", note)
            assert figures, note
            for figure in figures:
                assert float(figure) in allowed, f"{figure} in {note!r}"

    def test_every_length_letter_has_a_word(self):
        assert set(LENGTH_NAMES) == {"S", "R", "L"}
