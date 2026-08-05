# minus size — product doc

## The thesis

**Petite is a frame, not a height.**

The industry defines petite vertically: Ann Taylor sells petite to "5'4" and
under", Madewell to 5'3" and under with a 29" inseam cap. Everything in a petite
line is a shortened version of the standard block. That definition assumes the
only reason a garment misfits is that the wearer is short.

Petite is better defined **horizontally** — by frame:

| Measure | Threshold |
|---|---|
| Waist | ≤ 24" (size 0 in US jeans) |
| Rib cage / underbust | ≤ 32" |
| Hip | ≤ 30" |
| Cup | ≤ B |

A frame like that can arrive at any height. Petite **height** — 5'1" and under —
is then a genuinely separate axis, and a body can be either, both, or neither.
The garment consequences differ: a petite frame needs smaller circumferences, a
petite height needs shorter lengths, and the industry only sells the second one.

The case the current market has no answer for is a petite frame at ordinary
height: 5'4.5", a 24" waist and a 32" rib cage, on a 31" inseam. Petite lines
fit the circumferences and run short everywhere vertical. Standard lines fit the
lengths and swim at the waist. Sizing up and down never resolves it, because
size grades girth and length together while a body varies them independently.

Scope: **adults, 18+.** Adolescents are still growing and pass through stages of
incomplete development that produce small measurements for reasons unrelated to
adult frame size; applying these thresholds to a minor would misclassify normal
development as a body type.

Everything in this build exists to make that argument checkable rather than
assertable. Every quantity is in [QUANTITIES.md](QUANTITIES.md) with its formula
and source.

## Where the market leaves the gap

| | What it does | Why the gap stays open |
|---|---|---|
| ThirdLove Fit Finder | Quiz-based bra fit | Single brand; no measurements; nothing transfers |
| True Fit | Fit intelligence licensed to retailers | B2B — consumers never touch it; built on purchase/return history, not proportions |
| Brand "true size" widgets | "What size are you in brand X?" | Per-brand, per-session, no memory, no cross-brand comparison |

Nobody takes real measurements, computes a proportion profile, and ranks brands
against it. That is the wedge.

## What this build does

Three surfaces, one engine.

1. **Proportion profile** — computes leg-length share, waist-height share,
   waist-to-hip ratio, hip drop and bust span; positions each against a
   population reference; renders a to-scale silhouette with the standard block
   overlaid at the same height; and plots height against inseam over the three
   industry blocks to show whether a body is inside any of them.
2. **Bras** — modern-method band and cup, the legacy "+4" size beside it for
   contrast, sister sizes, and brands ranked on band range, cup grading, wire
   width against root width, and gore height against torso length.
3. **Bottoms** — derives the front rise that reaches the wearer's natural waist
   from crotch-to-waist, then ranks brands on rise fit, predicted waistband gap
   (their designed hip drop minus yours), and hem distance.

### The two calculations worth defending

**Rise.** Front rise is measured flat from the waistband seam to the crotch
seam, so it maps almost directly onto crotch-to-waist on the body. That makes
"your true high rise" a real, derivable number — and it is the number no brand
publishes on a body chart, because rise is a garment spec. This is why the
bottoms ranking weights rise heaviest: a waist an inch off can be altered, a
rise cut for a longer torso cannot, since every size in a range shares nearly
the same rise.

**Waistband gap.** A brand's designed hip drop is `hip − waist` at a given size.
When that exceeds the wearer's own hip drop, the waistband gaps at the back once
the hip fits. That is a prediction the engine can make before purchase, from
public size-chart data, and it is the single most common complaint in petite
denim reviews.

## Data status

Every figure carries a confidence level: `verified` (from the publisher's own
table), `sourced` (secondary source), `estimated` (no source). Full inventory in
[QUANTITIES.md](QUANTITIES.md).

**What is real now:** NHANES stature and waist; ANSUR II crotch-height ratio;
Aeropostale's full waist/hip grade; Pepper's AA–B range and sister-size rule;
Aerie and ThirdLove band/cup ranges; Madewell, J.Crew and Ann Taylor petite
rises and inseams; Abercrombie's length structure and Curve Love hip offset.

**What is still estimated, in order of how much it matters:**

1. **Waist-height share (0.620).** No public survey publishes waist height at
   the natural indentation, and this number drives every rise calculation.
   Highest-value thing to source or to sidestep by making waist-to-floor a
   required input.
2. **Rise contour allowance (1.5").** Calibrated against two published petite
   specs. Every additional real rise spec tightens it, and it moves every rise
   verdict.
3. **Front rise for most brands.** Rise is a garment spec on product pages, not
   a body chart. Everlane is the cheapest to promote — it publishes full garment
   measurements per style.
4. **Six of ten bra brands' band/cup ranges.**
5. **`bandRunsIn` / `cupRunsSteps`** — currently zeroed rather than guessed for
   every brand but CUUP. These should come from aggregated review language, not
   from a guess, because a wrong offset is worse than no offset.

## Build order from here

- [x] Proportion engine, to-scale silhouette, block-gap chart
- [x] Bra sizing with brand correction
- [x] Bottoms matching on rise, gap and inseam
- [ ] Replace population reference with sourced anthropometric data
- [ ] Transcribe 15–20 real brand charts by hand (tedious, fast, unblocks everything)
- [ ] Scrape size-chart pages to keep charts current — public HTML tables,
      respecting robots.txt
- [ ] Mine review text for fit language ("runs small", "rise too low for my
      torso") and have an LLM extract structured fit tags per brand. This is the
      layer that cannot be got from size charts, and the one that compounds.
- [ ] Crowdsourced "this fit me" submissions — measurements, brand, size,
      verdict. The proprietary dataset, built the way True Fit built theirs.
- [ ] Save/share a profile

## Case study structure

For the portfolio, the order that makes the argument:

1. **Personal problem** — repeatedly entering "sizes that worked" into per-brand
   widgets that never transfer.
2. **Validate it generalises** — talk to 8–10 people with *varied* proportions,
   not only short-and-light petites. Specifically look for the 5'5"-with-a-28"-inseam
   case and the 5'1"-with-a-long-torso case; if both report the same failure,
   the thesis holds and it is about ratios, not height.
3. **Competitive landscape** — the table above.
4. **The insight** — petite is a set of ratios.
5. **The build** — proportion engine first, because it needs no external data;
   bra sizing second, because a real formula exists; bottoms last, because
   that is where scraped data earns its keep.
6. **Real usage** — post to r/petite or r/femalefashionadvice, track sessions,
   prediction accuracy against reported outcomes, and testimonials.
7. **What I'd do differently.**

Section 6 is the part portfolios are actually judged on, and the part that takes
calendar time rather than build time. Start recruiting for step 2 while the data
work in the section above is still in progress — they are not sequential.

## Known limits

- Waist-to-floor is optional and estimated from height when absent. The estimate
  assumes average proportions, which is exactly the assumption this product
  exists to challenge, so an estimated profile understates its own case. The UI
  flags it; the fix is to make the measurement feel worth taking.
- Body-fat distribution, shoulder slope, rib spring and thigh-to-hip ratio all
  affect fit and none are captured.
- Bra shape hints (root width, breast shape) are self-reported and hard to
  self-assess accurately.
- Brand charts describe body measurements the garment is *drafted for*, not the
  garment itself. Two brands quoting the same body chart can fit differently.
- Size charts are averaged across a brand's whole range; individual styles vary
  more than sizes do, especially in rise.
