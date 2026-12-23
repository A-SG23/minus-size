"""The size she named must survive the answer.

Found live: asked "will Aeropostale super-low jeans 000L fit perfectly on me?",
the agent answered 000R and said nothing about the swap. She had asked about a
long inseam on a 31" leg — a question about hemming — and got an answer about a
different garment, presented as though it were the one she asked about.
"""

from __future__ import annotations

from agent.sizing import LENGTH_NAMES, reconcile, split_length

#: Aeropostale carries regular lengths only, in this catalogue.
AERO = ["000R", "00R", "0R", "2R", "4R", "6R", "8R", "10R", "12R"]
PACSUN = ["22", "23", "24", "25", "26"]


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
        # "32A" ends in a letter but A is not a length, and 34DD ends in D.
        assert split_length("32A") == ("32A", None)
        assert split_length("34DD") == ("34DD", None)

    def test_a_bare_letter_is_not_a_length_suffix(self):
        # An alpha size "S" is a size, not a waist with a short leg.
        assert split_length("S") == ("S", None)
        assert split_length("L") == ("L", None)


class TestWhenThereIsNothingToReconcile:
    def test_naming_no_size_says_nothing(self):
        assert reconcile(None, "000R", AERO) is None
        assert reconcile("   ", "000R", AERO) is None

    def test_getting_the_size_she_named_says_nothing(self):
        assert reconcile("000R", "000R", AERO) is None

    def test_case_and_padding_do_not_invent_a_mismatch(self):
        assert reconcile(" 000r ", "000R", AERO) is None


class TestTheLengthCase:
    """The live failure. 000L and 000R are one size cut to two lengths."""

    def test_it_says_the_waist_is_the_same_and_only_the_leg_differs(self):
        note = reconcile("000L", "000R", AERO)

        assert note is not None
        assert "000L" in note
        assert "same waist" in note
        assert "inseam" in note

    def test_it_admits_it_cannot_price_the_hem_on_a_length_it_has_not_measured(self):
        # She asked whether a long would fit "perfectly". The honest answer is
        # that nobody has measured one, not a confident number.
        note = reconcile("000L", "000R", AERO)

        assert "regular" in note
        assert "hemming" in note

    def test_a_stocked_length_is_not_disclaimed(self):
        # If the catalogue ever carries longs, the "I have not measured one"
        # sentence must stop appearing.
        with_longs = AERO + ["000L", "00L"]
        note = reconcile("000L", "000R", with_longs)

        assert note is not None
        assert "hemming" not in note

    def test_it_names_every_length_it_does_have(self):
        with_shorts = ["000R", "00R", "000S", "00S"]
        note = reconcile("000L", "000R", with_shorts)

        assert note is not None
        assert "short" in note and "regular" in note


class TestTheOtherMismatches:
    def test_a_stocked_size_she_named_is_answered_as_a_preference(self):
        note = reconcile("24", "22", PACSUN)

        assert note is not None
        assert "24" in note and "22" in note
        # Not "that is not a size" — the brand carries it, it just fits worse.
        assert "not a label" not in note

    def test_a_label_the_brand_does_not_carry_is_said_plainly(self):
        note = reconcile("18", "22", PACSUN)

        assert note is not None
        assert "not a label I have for this brand" in note

    def test_a_bra_size_mismatch_still_reconciles(self):
        note = reconcile("34AA", "32A", ["32A", "32AA", "34A"])

        assert note is not None
        assert "34AA" in note and "32A" in note


class TestItNeverInventsAMeasurement:
    def test_no_note_contains_an_inch_figure(self):
        # Every number in an answer traces to the engine. This module compares
        # strings, so a figure appearing here would be one nobody computed.
        notes = [
            reconcile("000L", "000R", AERO),
            reconcile("24", "22", PACSUN),
            reconcile("18", "22", PACSUN),
        ]
        for note in notes:
            assert note is not None
            assert '"' not in note
            assert "inches" not in note

    def test_every_length_letter_has_a_word(self):
        assert set(LENGTH_NAMES) == {"S", "R", "L"}
