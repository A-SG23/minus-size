"""Reconciling the size a shopper named with the size the engine picked.

A shopper who names a size has asked a specific question — "will 000L fit?" —
and answering with a bare "000R" silently rewrites it. She did not ask which
size is best; she asked about that one. Changing it without a word is the
conversational version of the thing this whole product exists to object to.

So the reconciliation is computed here, in Python, from the brand's own label
list, and attached to every recommendation. The model is told what she named so
its reasons stay coherent, but it is not trusted to remember to mention it. A
rule that fires only when the model feels like it is not a rule.

Nothing here invents a measurement. It compares strings and names the axis they
differ on, which is the one thing a label genuinely does tell you.
"""

from __future__ import annotations

#: Aeropostale's jeans run 000R, 00R, 0R and so on: a waist, then a length
#: letter. Short / Regular / Long is the same waist with the leg cut to a
#: different inseam — never a different size. It is the only scale in the
#: catalogue that works this way, which is exactly why it gets mistaken for one.
LENGTH_NAMES: dict[str, str] = {"S": "short", "R": "regular", "L": "long"}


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


def _lengths_in(labels: list[str]) -> set[str]:
    return {suffix for suffix in (split_length(a)[1] for a in labels) if suffix}


def reconcile(requested: str | None, chosen: str, available: list[str]) -> str | None:
    """One sentence on what happened to the size she asked about.

    None when there is nothing to reconcile: she named no size, or she named the
    one being recommended.

    `available` is the brand's own label list where the engine supplies it, and
    the ranked candidates otherwise. Either way it is the engine's, never ours.
    """
    if not requested or not requested.strip():
        return None

    asked = requested.strip()
    norm = asked.upper()
    if norm == chosen.strip().upper():
        return None

    upper_available = {a.strip().upper() for a in available}
    asked_waist, asked_length = split_length(norm)
    chosen_waist, chosen_length = split_length(chosen)

    # She named a size this brand does stock, and the engine preferred another.
    if norm in upper_available:
        return (
            f"You asked about {asked}, and I am pointing you at {chosen} instead "
            f"— your measurements land closer to that one."
        )

    # Same waist, different length. The important case, and the one most likely
    # to be waved away: these are not two sizes, they are one size cut to two
    # lengths, and the difference is entirely below the knee.
    if asked_length and chosen_length and asked_waist == chosen_waist:
        stocked = _lengths_in(list(upper_available))
        others = sorted(stocked - {asked_length})
        length_word = LENGTH_NAMES[asked_length]
        chosen_word = LENGTH_NAMES[chosen_length]

        line = (
            f"You asked about {asked}. That is the same waist as {chosen} — the "
            f"letter is the leg length, not the size — so the fit through the "
            f"waist, hip and rise is identical and only the inseam changes."
        )
        if asked_length not in stocked:
            only = (
                f"only the {LENGTH_NAMES[others[0]]} length"
                if len(others) == 1
                else "only " + ", ".join(LENGTH_NAMES[o] for o in others)
            )
            line += (
                f" I have {only} measured for this brand, so everything below is "
                f"the {chosen_word}: I cannot tell you how much longer the "
                f"{length_word} runs, or how much you would be hemming, without "
                f"measuring one."
            )
        return line

    # Named a label this brand does not have at all.
    return (
        f"You asked about {asked}, which is not a label I have for this brand. "
        f"{chosen} is what your measurements point to."
    )
