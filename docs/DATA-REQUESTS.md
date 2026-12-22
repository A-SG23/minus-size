# Data still needed

What could not be scraped, and the exact shape to collect it in.

## Why manual collection is needed at all

`pacsun.com`, `aeropostale.com` and `abercrombie.com` all return **403 Forbidden**
to automated fetches. Everything below that is marked verified came out of
search-result snippets rather than the page itself, which works by luck and
cannot be run systematically or refreshed. Anything a browser can see in two
seconds is currently unavailable to a scraper.

Three ways round it, in order of effort:

1. **Copy the numbers by hand** into the tables below. Fastest for the first
   twenty styles, and every one of them immediately improves a real prediction.
2. **Browser-side scraping** — a bookmarklet or devtools snippet run while
   logged in as a normal visitor, which does not hit the bot wall.
3. **A headless browser with a real user agent** (Playwright) rather than a
   plain HTTP fetch. Heavier, and still fragile against anti-bot measures.

## What is already real

| Brand | Styles with published rise | Body chart |
|---|---|---|
| PacSun | 3 of 5 (Casey, Mom, High Waisted Straight) | ✅ sizes 23+ |
| Everlane | 5 of 5 | ❌ estimated |
| Aeropostale | 2 of 2 (one measured off an owned pair) | ✅ sizes 00+ |
| Abercrombie | 1 (Curve Love Ultra High Rise 90s Straight) | ❌ estimated |
| Madewell, J.Crew, Ann Taylor | rise only, no styles modelled | ❌ estimated |
| Levi's, AGOLDE, Uniqlo, Mott & Bow, Reformation | none | ❌ estimated |

## Request 1: garment specs per style

The single highest-value thing to collect. Rise is a **style** property, and a
brand-level average describes no real garment. Every row below turns one brand
from a guess into a prediction.

From any product page, the "Product Details" or "Fit & Sizing" block:

```
brand | style name | front rise (in) | rise measured at size | inseams offered (in) | leg opening (in, optional)
```

Example of a filled row:

```
PacSun | Casey Low Rise Baggy | 9.125 | 26 | 31, 33, 35 | -
```

Priority order, highest first:

1. **PacSun** — the two rises still on your word rather than a spec: the fitted
   low rise (~7.5") and the mid rise (~10"). Style names for each would let the
   tool name a product instead of a rise class.
2. **Aeropostale** — the super low-rise *regular* (non-baggy). Yours measures a
   6" rise; the published spec would confirm it and give the inseam options.
3. **Levi's, AGOLDE, Uniqlo, Mott & Bow, Reformation** — two or three styles
   each, spanning their rise range.
4. **Gap, Old Navy, American Eagle, Hollister, Zara, H&M, LOFT, Brandy
   Melville** — not modelled at all yet.

## Request 2: waist and hip for the sizes below the chart

Both brands stock sizes their chart never lists, which is exactly where the
predictions are weakest and where this frame actually shops.

```
brand | size | waist (in) | hip (in) | source
```

Needed:

- **Aeropostale 000** — the chart starts at 00. The graded estimate puts the hip
  at 32.5"; a verified fit record says that is several inches too generous.
- **PacSun 22** — the chart starts at 23.

The reliable way to get these is a tape measure on a garment you own, laid flat:
waistband edge to edge doubled, and the same across the hip at the fullest point
of the seat. That is better data than the body chart anyway, because it measures
the garment rather than the body it was drafted for.

## Request 3: body charts

Lower priority, since waist and hip matter less than rise for this frame and the
grade rule approximates them adequately.

```
brand | size label | waist (in) | hip (in)
```

Needed for: Abercrombie, Everlane, Levi's, AGOLDE, Uniqlo, Mott & Bow,
Reformation, J.Crew, Ann Taylor.

## Request 4: bra brand ranges

Six of the ten bra brands carry estimated band and cup ranges. The published
range is usually one click away in a size guide or a product filter.

```
brand | smallest band | largest band | smallest cup | largest cup | separate footprint sizing? (y/n)
```

Needed for: Little Women, Negative Underwear, Panache/Cleo, Natori, Wacoal,
SKIMS. Also worth confirming **art class's** band range, since only its A-only
cup range and S/M/L tiers are currently confirmed.

## Request 5: Revice — a whole brand, highest priority

Revice has no entry in `src/data/bottomBrands.ts` at all, so the engine cannot
score it. Two eval cases already depend on it (`case_012` The Amelia Pant
Oakland, `case_013` TLC Stellar Midnight, both expecting a 24), and both are
currently unscoreable.

It is worth a full entry rather than an estimate, because on the account above
it sits in a gap no brand in the engine covers: a size range starting at 22, a
genuinely low rise, and inseams long enough for a tall wearer. That combination
is the long-leg/short-torso case the proportion engine was built around, and no
current brand serves both ends of it.

Most useful first, since the engine weights them in this order:

**a. Styles** — one row per named style. Rise is a style property, so this
matters more than the body chart.

```
style name | front rise (in) | inseam options (in) | leg shape | source
```

**b. Body chart** — every size, including any stocked below the published chart.

```
size label | waist (in) | hip (in)
```

**c. Brand-level facts**

```
smallest stocked size | largest stocked size | sizes stocked but NOT on the chart
inseam lengths offered (short/regular/long, in inches)
waistband give when pulled (in) — rigid denim is 0, stretch is usually 1 to 1.5
does a petite or short line exist? (y/n)
```

**d. For the two eval cases specifically** — this converts them from unscoreable
to labelled. Measured off the garment laid flat beats any chart:

```
style | size owned | garment waist (in) | garment inseam (in) | front rise (in) | hemmed? how much?
```

A product page's "Product Details" or "Fit & Sizing" block usually has the rise
and inseam. If the site blocks a plain fetch the way PacSun and Aeropostale do,
copying the block by hand is faster than fighting it.

## Where to put the answers

Filled rows go straight into `src/data/bottomBrands.ts` and
`src/data/braBrands.ts`. Every entry carries a `confidence` field — move it from
`estimated` to `verified` as each is confirmed, and update `sourceNote` to say
what was checked.

---

## Request 6: `publishedLabels` — why every answer says "low confidence"

Found on 2026-12-21, while testing the Phase 2 graph against live data. Four
real requests all came back `confidence: low`, and all four for the same
reason — which turns out to be the product's own thesis, showing up in the
data.

The engine marks a size row estimated when the brand stocks that size but does
not publish its measurements:

```ts
chartEstimated = brand.publishedLabels && !brand.publishedLabels.includes(size.label)
```

And in `src/data/bottomBrands.ts`:

```ts
const PACSUN_PUBLISHED = ['23', '24', ... '32']   // 22 is stocked, not published
const AERO_PUBLISHED   = ['00', '0', ... '12']    // 000 is stocked, not published
```

**The two sizes that fit a petite frame are the two sizes neither brand
publishes measurements for.** Confidence is low because the numbers genuinely
do not exist publicly — not because the engine is unsure of its maths.

That reframes what data helps:

| Source | Effect |
|---|---|
| The brand's published size chart | **Little.** PacSun's chart starts at 23. It does not contain the size being recommended. |
| **Measured garments** — a tape measure on 000s and 22s already owned | **Direct.** This is the only source for those rows. `knowledge_chunks.source_kind` already has `measured_garment`. |
| More eval rows | **None on confidence.** The eval set measures accuracy; it is the scoreboard, not the player. |

### What would help most, in order

1. **Measured garment specs for the unpublished small sizes.** Laid-flat waist
   doubled, hip, front rise, inseam, for each 000 / 22 / XXS garment owned.
   Where these become real numbers, `chartEstimated` turns off and the gap
   penalty stops being damped.

2. **`publishedLabels` for the other 23 brands.** Only `pacsun` and
   `aeropostale` have the field at all. For everyone else `chartEstimated` is
   always false — not because their numbers are published, but because nobody
   recorded which labels are. So confidence is currently *overstated* for 23
   brands and honestly stated for the 2 that were done properly. Just the list
   of sizes each brand's chart actually prints a waist and hip for.

3. **Fit notes, for retrieval.** Every live run retrieved zero notes, including
   the bra request where retrieval did fire. R3 requires each note used to be
   cited, and with an empty corpus there is nothing to cite. One note per owned
   garment, in the `data/fit_notes/` format, is enough to make retrieval real.
