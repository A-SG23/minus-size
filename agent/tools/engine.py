"""The minus. sizing engine, as a typed tool (PRD R2).

The engine is TypeScript and stays TypeScript. This module is a client, not a
reimplementation: it sends measurements to ``/api/engine`` and validates what
comes back. It must never compute, round, re-rank or adjust a fit figure. If a
number here looks wrong, the fix belongs in ``src/engine/*``.

The models below mirror ``api/_schema.ts`` and ``api/engine.ts`` and are kept in
step by hand. ``agent/tests/test_engine_contract.py`` runs the same golden cases
as ``src/engine/__tests__/golden.test.ts``, so a drift between the two sides
fails there rather than in production.
"""

from __future__ import annotations

from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, model_validator

from agent.config import get_settings
from agent.sizing import squash, style_needles

BreastShape = Literal["shallow", "average", "full-on-top", "full-on-bottom"]
RootWidth = Literal["narrow", "average", "wide"]
Footprint = Literal["small", "medium", "large"]
BandFit = Literal["snug", "standard", "relaxed"]
RiseClass = Literal["low", "mid", "high", "any"]
Category = Literal["bra", "bottoms", "both"]


#: The widest waist minus. is built for, in inches. Mirrors api/_schema.ts.
#:
#: A SCOPE limit, not a judgement: a 34" waist is a real waist, it is simply
#: outside the frame this tool has brand data for. Anything Miss Minus says about
#: it must be phrased that way (R6 forbids a negative line about a body).
WAIST_MAX_IN = 30.0
WAIST_MIN_IN = 18.0
CM_PER_IN = 2.54

#: Numeric cup: the index IS the bust-minus-ribcage span in whole inches, so
#: A = 1", B = 2", C = 3", D = 4". AA is the half-inch case below A; AAA is -1.
CUP_LETTERS = ["AA", "A", "B", "C", "D", "DD", "DDD", "G", "H", "I", "J", "K"]


def cup_index_from_letter(letter: str) -> int | None:
    """Numeric cup behind a printed letter, or None if this scale omits it.

    None rather than 0: a 0 would read as AA, which is a real cup.
    """
    normalized = letter.strip().upper()
    if normalized == "AAA":
        return -1
    try:
        return CUP_LETTERS.index(normalized)
    except ValueError:
        return None


def cup_letter(index: int) -> str:
    if index <= -2:
        return "below AAA"
    if index == -1:
        return "AAA"
    return CUP_LETTERS[min(index, len(CUP_LETTERS) - 1)]


class WaistUnitError(ValueError):
    """The waist does not read as inches in scope.

    ``code`` is ``waist_looks_like_cm`` when the value converts to a waist we do
    serve, and ``waist_unclear`` when it is wrong in either unit. The graph turns
    this into one clarifying question rather than echoing a raw message.
    """

    def __init__(self, message: str, code: str, detail: dict[str, Any]):
        super().__init__(message)
        self.code = code
        self.detail = detail


def check_waist(waist_in: float) -> None:
    """Mirror of ``checkWaist`` in api/_schema.ts. Both sides must agree."""
    if WAIST_MIN_IN <= waist_in <= WAIST_MAX_IN:
        return

    as_inches = waist_in / CM_PER_IN
    if WAIST_MIN_IN <= as_inches <= WAIST_MAX_IN:
        raise WaistUnitError(
            f"a waist of {waist_in:g} looks like centimetres; that is {as_inches:.1f} inches",
            "waist_looks_like_cm",
            {"given": waist_in, "as_inches": round(as_inches, 1), "unit": "cm"},
        )

    raise WaistUnitError(
        f"a waist of {waist_in:g} does not read as inches or centimetres: "
        f'{WAIST_MAX_IN:g}" is the widest waist minus. covers, and '
        f'{waist_in:g} cm would be {as_inches:.1f}"',
        "waist_unclear",
        {
            "given": waist_in,
            "max_inches": WAIST_MAX_IN,
            "min_inches": WAIST_MIN_IN,
            "as_inches_if_cm": round(as_inches, 1),
        },
    )


class EngineError(RuntimeError):
    """The engine could not answer. Carries the status so callers can branch."""

    def __init__(self, message: str, status: int | None = None, payload: Any = None):
        super().__init__(message)
        self.status = status
        self.payload = payload


class UnknownBrandError(EngineError):
    """No size chart exists for this brand.

    Raised rather than answered, so Miss Minus can say she has no chart instead
    of inventing one. Inventing a size is the first risk in the PRD's table.
    """

    def __init__(self, brand_id: str, known: list[str]):
        super().__init__(f"no size chart for brand {brand_id!r}", status=404)
        self.brand_id = brand_id
        self.known = known


class Measurements(BaseModel):
    """The 11 measurements, named as the TypeScript engine names them.

    Bounds mirror ``api/_schema.ts``. They exist to catch centimetres sent as
    inches, not to judge a body: a real measurement outside them is a caller bug,
    and failing loudly beats returning a confident wrong size.
    """

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    heightIn: float = Field(..., ge=36, le=96)
    underbustIn: float = Field(..., ge=18, le=60)
    bustIn: float = Field(..., ge=20, le=70)
    # Wide on purpose: _check_waist below owns the real rule.
    waistIn: float = Field(..., gt=0, lt=400)
    hipIn: float = Field(..., ge=20, le=80)
    inseamIn: float = Field(..., ge=18, le=45)

    waistToFloorIn: float | None = Field(None, ge=24, le=60)
    breastShape: BreastShape | None = None
    rootWidth: RootWidth | None = None
    breastFootprint: Footprint | None = None
    bandFit: BandFit | None = None
    armscyeIn: float | None = Field(None, ge=10, le=30)
    upperArmIn: float | None = Field(None, ge=6, le=25)
    risePreference: RiseClass | None = None

    @model_validator(mode="after")
    def _waist_in_scope(self) -> Measurements:
        check_waist(self.waistIn)
        return self

    @model_validator(mode="after")
    def _bust_over_ribcage(self) -> Measurements:
        if self.bustIn < self.underbustIn:
            raise ValueError(
                f"bustIn ({self.bustIn}) is below underbustIn ({self.underbustIn}); "
                "these are probably swapped"
            )
        return self

    def to_payload(self) -> dict[str, Any]:
        """Drop unset optionals so the engine sees absence, not null."""
        return self.model_dump(exclude_none=True)


# -- Response ---------------------------------------------------------------
# Deliberately permissive (extra="allow"): the engine may add a field without
# this client breaking. Every field the agent actually relies on is declared.


class _Loose(BaseModel):
    model_config = ConfigDict(extra="allow")


class BraSizeOut(_Loose):
    #: The printed size, e.g. "32A". Prefer this over `cup`: brand correction
    #: rebuilds the label, and `cup` is not always rebuilt with it.
    label: str
    band: int | None = None
    #: The cup LETTER, e.g. "B". Empty string when the index is below AA.
    cup: str | None = None
    #: The cup as a number, for stepping one cup either way.
    cupIndex: int | None = None


class BottomSizeRow(_Loose):
    """The chart row the engine used. These are the numbers an answer cites."""

    label: str
    waistIn: float
    hipIn: float
    frontRiseIn: float


class BrandOut(_Loose):
    id: str
    name: str
    confidence: str
    sourceNote: str | None = None
    source: str | None = None
    url: str | None = None


class BraMatchOut(_Loose):
    brand: BrandOut
    size: BraSizeOut
    available: bool
    trusted: bool
    score: float
    note: str
    reasons: list[str] = Field(default_factory=list)
    cautions: list[str] = Field(default_factory=list)


class BottomMatchOut(_Loose):
    brand: BrandOut
    size: BottomSizeRow
    chartEstimated: bool
    trusted: bool
    score: float
    waistGapIn: float
    riseClass: str
    riseExcessIn: float
    riseSits: str
    bestInseam: float
    #: The alteration. Computed by the engine; the model only reports it.
    hemIn: float
    note: str
    reasons: list[str] = Field(default_factory=list)
    cautions: list[str] = Field(default_factory=list)


class BrasOut(_Loose):
    recommended: BraSizeOut
    sisterSizes: list[str] = Field(default_factory=list)
    matches: list[BraMatchOut] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class BottomsOut(_Loose):
    trueHighRiseIn: float
    midRiseIn: float
    lowRiseIn: float
    targetInseamIn: float
    matches: list[BottomMatchOut] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class EngineResult(_Loose):
    profile: _Loose
    petite: _Loose | None = None
    bras: BrasOut | None = None
    bottoms: BottomsOut | None = None

    def ranked_labels(self, category: Category) -> list[str]:
        """Size labels the model is allowed to choose from, best first.

        The model may pick among these and nothing else. Anything outside this
        list is a size the engine never ranked.
        """
        if category == "bra" and self.bras:
            return [m.size.label for m in self.bras.matches]
        if category == "bottoms" and self.bottoms:
            return [m.size.label for m in self.bottoms.matches]
        return []


async def call_engine(
    measurements: Measurements,
    *,
    brand_id: str | None = None,
    trusted_ids: list[str] | None = None,
    category: Category = "both",
    style_name: str | None = None,
    client: httpx.AsyncClient | None = None,
) -> EngineResult:
    """Call the TypeScript engine and validate the response.

    Raises:
        UnknownBrandError: the brand has no size chart.
        EngineError: anything else, including a validation rejection (422).
    """
    settings = get_settings()
    payload: dict[str, Any] = {
        "measurements": measurements.to_payload(),
        "category": category,
    }
    if brand_id:
        payload["brandId"] = brand_id
        # Only with a brand: the engine refuses a style on its own.
        if style_name:
            payload["styleName"] = style_name
    if trusted_ids:
        payload["trustedIds"] = trusted_ids

    owns_client = client is None
    client = client or httpx.AsyncClient(timeout=settings.engine_timeout_s)
    try:
        response = await client.post(settings.engine_url, json=payload)
    except httpx.HTTPError as exc:
        raise EngineError(f"could not reach the sizing engine: {exc}") from exc
    finally:
        if owns_client:
            await client.aclose()

    if response.status_code == 404:
        body = response.json()
        if body.get("error") == "unknown brandId":
            known = list(body.get("knownBraBrands", [])) + list(body.get("knownBottomBrands", []))
            raise UnknownBrandError(body.get("brandId", brand_id or "?"), known)

    if response.status_code != 200:
        try:
            body = response.json()
        except ValueError:
            body = response.text
        raise EngineError(
            f"engine returned {response.status_code}", status=response.status_code, payload=body
        )

    return EngineResult.model_validate(response.json())


class Brand(BaseModel):
    """A brand the engine has a chart for."""

    model_config = ConfigDict(extra="allow")

    id: str
    name: str
    #: Bottoms only: the exact names of the styles the engine has measured.
    styles: list[str] = Field(default_factory=list)


class BrandCatalogue(BaseModel):
    bras: list[Brand] = Field(default_factory=list)
    bottoms: list[Brand] = Field(default_factory=list)

    def ids(self) -> list[str]:
        return sorted({b.id for b in [*self.bras, *self.bottoms]})

    def resolve(self, text: str) -> str | None:
        """Best-effort match of a shopper's wording onto an exact brand id.

        Deliberately conservative. The parse model is told to return null rather
        than guess, and this is the same rule in code: it matches an id or a
        display name, case and spacing ignored, and otherwise gives up. A fuzzy
        match that lands on the wrong brand produces a confidently wrong answer
        against the wrong size chart, which is worse than no answer.
        """
        needle = "".join(text.lower().split())
        if not needle:
            return None
        for brand in [*self.bras, *self.bottoms]:
            if needle == "".join(brand.id.lower().split()):
                return brand.id
            if needle == "".join(brand.name.lower().split()):
                return brand.id
        # A display name like "art class (Target)" should match "art class".
        for brand in [*self.bras, *self.bottoms]:
            bare = brand.name.lower().split("(")[0]
            if needle == "".join(bare.split()):
                return brand.id
        return None

    def styles_for(self, brand_id: str | None) -> list[str]:
        for brand in self.bottoms:
            if brand.id == brand_id:
                return list(brand.styles)
        return []

    def resolve_style(self, brand_id: str | None, text: str | None) -> str | None:
        """Her words for a style, onto one exact style name of that brand.

        As conservative as `resolve`. An exact name wins; otherwise the words
        must sit inside exactly one style's name ("kaia" in "Kaia Ultimate Low
        Rise"). Two candidates is no answer: "super low" is three Aeropostale
        styles, and picking one would be a guess.
        """
        styles = self.styles_for(brand_id)
        if not styles:
            return None
        for needle in style_needles(text or ""):
            for style in styles:
                if needle == squash(style):
                    return style
            candidates = [style for style in styles if needle in squash(style)]
            if len(candidates) == 1:
                return candidates[0]
            if candidates:
                return None  # several: a guess either way
        return None


async def fetch_brands(client: httpx.AsyncClient | None = None) -> BrandCatalogue:
    """The brands the engine can size, read from the engine itself.

    Not duplicated in Python: src/data/*Brands.ts is the one source of truth for
    which brands exist, so this asks rather than restates.
    """
    settings = get_settings()
    owns_client = client is None
    client = client or httpx.AsyncClient(timeout=settings.engine_timeout_s)
    try:
        response = await client.get(settings.engine_url)
    except httpx.HTTPError as exc:
        raise EngineError(f"could not reach the sizing engine: {exc}") from exc
    finally:
        if owns_client:
            await client.aclose()

    if response.status_code != 200:
        raise EngineError(f"engine returned {response.status_code}", status=response.status_code)
    return BrandCatalogue.model_validate(response.json().get("brands", {}))
