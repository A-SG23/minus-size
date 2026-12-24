"""Reconciling the size a shopper named with the size the engine picked.

A shopper who names a size has asked a specific question — "will 000L fit?" —
and answering with a bare "000R" silently rewrites it. She did not ask which
size is best; she asked about that one. Changing it without a word is the
conversational version of the thing this whole product exists to object to.

So the reconciliation is computed here, in Python, from the engine's own data,
and attached to every recommendation. The model is told what she named so its
reasons stay coherent, but it is not trusted to remember to mention it. A rule
that fires only when the model feels like it is not a rule.

Lengths are the other half. A short, regular and long are one size cut to three
inseams, so a length is never a different size — but it is the difference
between a jean that needs nothing and one that needs two inches off. Where the
engine's data names the lengths, this module says which one to buy and what the
one she asked about would do.

Every figure here comes from the engine's response or her own measurements. The
only arithmetic is the gap between an inseam and hers, which is the same
subtraction the engine uses for `hemIn`.
"""

from __future__ import annotations

#: Short / Regular / Long. On Aeropostale the letter is printed in the label
#: (000S, 000R, 000L); on PacSun it is picked separately at checkout.
LENGTH_NAMES: dict[str, str] = {"S": "short", "R": "regular", "L": "long"}
LETTER_FOR_NAME: dict[str, str] = {name: letter for letter, name in LENGTH_NAMES.items()}

#: Inches. Below this an inseam counts as matching hers, mirroring the engine's
#: own half-inch "within half an inch of yours" threshold, halved again so a
#: genuine half-inch difference is still reported.
_SAME_LENGTH_IN = 0.25


def split_length(label: str) -> tuple[str, str | None]:
    """Split "000L" into ("000", "L"). A label with no length suffix keeps None.

    The waist part has to be all digits, so a bra's "32A" or an alpha "XS" is
    left alone — only a numeric waist followed by S, R or L counts.
    """
    cleaned = label.strip().upper()
    if len(cleaned) < 2:
        return cleaned, None

    head, tail = cleaned[:-1], cleaned[-1]
    if tail in LENGTH_NAMES and head.isdigit():
        return head, tail
    return cleaned, None


def length_letter_for(inseam: float | None, lengths: dict[str, float] | None) -> str | None:
    """Which named length an inseam is, if the style names its lengths."""
    if inseam is None or not lengths:
        return None
    for letter, value in lengths.items():
        if abs(float(value) - float(inseam)) < 0.01:
            return letter
    return None


def purchasable_label(engine_label: str, chosen_letter: str | None) -> str:
    """The label a shopper would actually find on the tag.

    The engine grades sizes, so Aeropostale's label list holds only the R. When
    its inseam pick is the short, the size to buy is printed 000S. A brand that
    prints no length letter (PacSun's "22") is returned unchanged.
    """
    waist, letter = split_length(engine_label)
    if letter and chosen_letter and chosen_letter != letter:
        return f"{waist}{chosen_letter}"
    return engine_label


def match_label(match: dict) -> str | None:
    """The purchasable label for one engine match. Used everywhere a label is
    shown or compared, so the allow-list, the options and the card agree."""
    label = (match.get("size") or {}).get("label")
    if not label:
        return None
    lengths = (match.get("style") or {}).get("lengths")
    return purchasable_label(label, length_letter_for(match.get("bestInseam"), lengths))


def _num(x: float) -> str:
    """33.0 -> "33", 33.25 -> "33.25"."""
    rounded = round(float(x), 2)
    return str(int(rounded)) if rounded == int(rounded) else f"{rounded:g}"


def _inches(x: float) -> str:
    return f"{_num(x)} inch" if round(float(x), 2) == 1 else f"{_num(x)} inches"


def _versus_hers(inseam: float, wearer: float | None) -> str:
    """How an inseam sits against hers, as a clause."""
    if wearer is None:
        return ""
    gap = float(inseam) - float(wearer)
    if gap > _SAME_LENGTH_IN:
        return f" against your {_num(wearer)}, so it would run {_inches(gap)} long and need hemming"
    if gap < -_SAME_LENGTH_IN:
        return f" against your {_num(wearer)}, so it would end {_inches(-gap)} short"
    return f", which matches your {_num(wearer)}"


def reconcile(
    requested: str | None,
    chosen: str,
    available: list[str],
    *,
    requested_length: str | None = None,
    lengths: dict[str, float] | None = None,
    chosen_inseam: float | None = None,
    wearer_inseam: float | None = None,
) -> str | None:
    """What happened to the size or length she asked about, in a sentence or two.

    None when there is nothing to reconcile: she named nothing, or what she
    named is what is being recommended.

    `chosen` is the purchasable label. `available` is the brand's own label list
    where the engine supplies it, and the ranked candidates otherwise.
    """
    asked = requested.strip() if requested and requested.strip() else None
    asked_waist, asked_letter = split_length(asked) if asked else (None, None)
    letter_in_label = asked_letter is not None
    if asked_letter is None and requested_length:
        asked_letter = LETTER_FOR_NAME.get(requested_length.strip().lower())

    if asked is None and asked_letter is None:
        return None

    chosen_waist, chosen_letter = split_length(chosen)
    if chosen_letter is None:
        chosen_letter = length_letter_for(chosen_inseam, lengths)

    # --- A different size, not just a different length -----------------------
    if asked is not None and asked_waist != chosen_waist:
        available_waists = {split_length(a)[0] for a in available}
        if asked_waist in available_waists:
            return (
                f"You asked about {asked}, and I am pointing you at {chosen} instead "
                f"— your measurements land closer to that one."
            )
        return (
            f"You asked about {asked}, which is not a label I have for this brand. "
            f"{chosen} is what your measurements point to."
        )

    # --- The same size: only the length can differ ---------------------------
    if asked_letter is None or asked_letter == chosen_letter:
        return None

    asked_name = LENGTH_NAMES[asked_letter]
    subject = asked if letter_in_label else f"the {asked_name}"
    opening = f"You asked about {subject}."
    if letter_in_label:
        opening += (
            f" That is the same waist as {chosen} — the letter is the leg length, "
            f"not the size — so the waist, hip and rise are identical and only the "
            f"inseam changes."
        )

    if lengths and asked_letter in lengths:
        asked_inseam = lengths[asked_letter]
        line = f"{opening} The {asked_name} is a {_num(asked_inseam)}-inch inseam"
        line += _versus_hers(asked_inseam, wearer_inseam) + "."
        if chosen_letter and chosen_letter in lengths:
            line += (
                f" The {LENGTH_NAMES[chosen_letter]}, at {_num(lengths[chosen_letter])}"
                f" inches, is the closer match."
            )
        return line

    # She asked about a length nobody has measured. Say so, rather than guess.
    # Only inseam data counts as "measured": a label list can show that a 000L
    # exists, but not how long it is.
    tail = f"; everything below is for the {_num(chosen_inseam)}-inch inseam" if chosen_inseam else ""
    if lengths:
        known = [LENGTH_NAMES[k] for k in ("S", "R", "L") if k in lengths]
        have = f"only the {known[0]} length" if len(known) == 1 else "only the " + " and ".join(known)
        gap = f"I have {have} measured for this style"
    else:
        gap = "I do not have this style's lengths measured"
    return (
        f"{opening} {gap}, so I cannot tell you how the {asked_name} runs or how "
        f"much you would be hemming{tail}."
    )


def squash(text: str) -> str:
    """Case, spacing and punctuation ignored: "Low-Key" == "lowkey"."""
    return "".join(ch for ch in text.lower() if ch.isalnum())


#: Words a shopper wraps a style name in. "Jorts" and "shorts" are not here:
#: Aeropostale's "Skater Jorts" is a style, not a wrapper.
_STYLE_WRAPPERS = {"jean", "jeans", "pant", "pants"}


def style_needles(text: str) -> list[str]:
    """Her words as given, then without "the" in front or "jeans" behind."""
    words = text.lower().split()
    needles = [squash(text)]
    if words and words[0] == "the":
        words = words[1:]
    if words and words[-1] in _STYLE_WRAPPERS:
        words = words[:-1]
    stripped = squash(" ".join(words))
    if stripped != needles[0]:
        needles.append(stripped)
    return [needle for needle in needles if needle]


def style_note(
    requested: str | None,
    resolved: str | None,
    answered: str | None,
    brand: str,
) -> str | None:
    """She named a style and the answer is about a different one.

    Only where the brand has measured styles to choose among. `resolved` is the
    exact style her words matched in parse, and the engine scores only that
    style when there is one, so the two disagree only when her words matched
    none of the brand's styles, or more than one.

    Silent when her words still fit the style answered. "Super-low" is three
    Aeropostale styles, so it resolves to none of them, but an answer about
    their Super Low-Rise is an answer about what she described, and the card
    names the style.
    """
    if not requested or not answered or answered == resolved:
        return None
    if any(needle in squash(answered) for needle in style_needles(requested)):
        return None
    return (
        f"I can't match \u201c{requested}\u201d to a single {brand} style I have measured, "
        f"so this is for their {answered}, the one of theirs that fits you best."
    )

