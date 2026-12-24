"""The structured answer (R4) and the structures the LLM is allowed to produce.

Two rules shape everything here.

The engine does the maths. The model routes, retrieves, asks and explains, and
never invents a size-chart number. So `size` is validated against the list of
labels the engine ranked: a model that names anything else is rejected rather
than trusted.

An uncitable note is not usable. Every source carries a label, so an answer can
always show its working (user story 4).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Confidence = Literal["low", "medium", "high"]
Category = Literal["bra", "bottoms", "shirt", "both"]
FitIntent = Literal["true_to_size", "fitted", "relaxed", "oversized"]
FabricStretch = Literal["none", "some", "high"]
LengthName = Literal["short", "regular", "long"]


class ParsedRequest(BaseModel):
    """R1: what the shopper asked for, pulled out of free text or a pasted link.

    Every field is optional because a shopper may give very little — "will these
    fit?" with a link is a real request. What is missing becomes either a
    clarifying question or a stated assumption, never a silent guess.
    """

    model_config = ConfigDict(extra="forbid")

    brand_name: str | None = Field(None, description="Brand as the shopper wrote it")
    brand_id: str | None = Field(None, description="Matched id from src/data/*Brands.ts")
    item_name: str | None = Field(None, description="The product, as named by the shopper")
    #: A named style or product line ("the Kaia", "Casey"), in her words. The
    #: pair mirrors brand_name / brand_id: the words she used, and the exact
    #: style they resolve to. A brand is otherwise represented by its
    #: best-scoring style, which answers a Kaia question with another jean's
    #: numbers.
    requested_style: str | None = Field(
        None, description="A style or product line the shopper named, in their words"
    )
    style_name: str | None = Field(
        None, description="Exact style name from the known styles for that brand, or null"
    )
    #: A size she named herself, verbatim, e.g. "000L". Captured because asking
    #: "will 000L fit?" is a question about 000L — answering with a different
    #: label and no comment silently rewrites what she asked.
    requested_size: str | None = Field(
        None, description="A size label the shopper named, copied exactly as written"
    )
    #: A leg length named in words ("in the long"). A letter inside a label, like
    #: the L in 000L, stays in `requested_size` and is split out in Python, where
    #: it cannot be misread.
    requested_length: LengthName | None = Field(
        None, description="A leg length the shopper named in words: short, regular or long"
    )
    category: Category | None = None
    fabric_stretch: FabricStretch | None = None
    fit_intent: FitIntent | None = Field(None, description="How they want it to sit")
    item_url: str | None = None

    #: Set when the shopper names a brand the engine has no chart for. The agent
    #: says so plainly rather than guessing from a similar brand.
    unknown_brand: bool = False


class Source(BaseModel):
    """One citation. `label` is required because an uncitable note is unusable."""

    model_config = ConfigDict(extra="forbid")

    label: str
    url: str | None = None
    kind: Literal["size_chart", "fit_note", "fit_record", "engine"] = "fit_note"


class Recommendation(BaseModel):
    """R4: the answer. This is what the API returns and the UI renders."""

    model_config = ConfigDict(extra="forbid")

    size: str = Field(..., description="Must be one of the engine's ranked labels")
    confidence: Confidence
    alteration: str | None = Field(
        None,
        description=(
            "What to change and by how much, e.g. 'hem 2 inches'. None means nothing "
            "needs altering. Derived from the engine's hemIn, not from the model."
        ),
    )
    reasons: list[str] = Field(
        ..., min_length=1, description="Why this size, in the shopper's terms"
    )
    sources: list[Source] = Field(default_factory=list)

    #: What happened to the size she named, when she named one and it is not the
    #: one being recommended. Computed in `agent.sizing`, never by the model:
    #: a rule that fires only when the model remembers it is not a rule.
    size_note: str | None = None

    #: The inseam to buy, for bottoms: the engine's own `bestInseam`. With
    #: `length_name` where the style names its lengths, so a PacSun answer can
    #: say "the short" and not leave her to buy the regular by default.
    inseam_in: float | None = None
    length_name: LengthName | None = None
    #: The style the answer is about, from the engine's match. Shown with the
    #: size because "22" alone does not say which PacSun jean it is for.
    style_name: str | None = None

    #: Carried through so the UI can show the chart row behind the pick
    #: (user story 4) without a second call.
    chart_row: dict | None = None

    @field_validator("reasons")
    @classmethod
    def _reasons_are_not_empty_strings(cls, v: list[str]) -> list[str]:
        cleaned = [r.strip() for r in v if r.strip()]
        if not cleaned:
            raise ValueError("a recommendation must give at least one reason")
        return cleaned


class ModelAnswer(BaseModel):
    """What the LLM is asked to return at the recommend step.

    Deliberately smaller than `Recommendation`: the model picks and explains,
    while `size` is checked against the engine's ranking and `alteration` is
    filled in from the engine's own `hemIn`. Letting the model write the
    alteration would make it the source of a number, which it must never be.
    """

    model_config = ConfigDict(extra="forbid")

    size: str = Field(..., description="Exactly one of the offered engine labels")
    confidence: Confidence
    reasons: list[str] = Field(..., min_length=1, max_length=4)
    used_source_labels: list[str] = Field(
        default_factory=list,
        description="Labels of the fit notes actually used. Omit a note you did not use.",
    )


class ClarifyingQuestion(BaseModel):
    """R5. `fields` is what an answer would fill in, so the graph can route it.

    Grouped rather than single because some fields are only useful together:
    for bras, `bandFit` and `breastFootprint` on their own each move the answer
    further from the truth than asking neither (see the golden tests).
    """

    model_config = ConfigDict(extra="forbid")

    question: str
    fields: list[str] = Field(..., min_length=1)
    options: list[str] = Field(default_factory=list)
    why: str = Field(..., description="One line on what it changes, shown to the shopper")
