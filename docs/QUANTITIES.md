# Quantities the engine runs on

Every derived number the recommendations depend on, what it is computed from,
and where the reference value came from. Confidence is `verified` (from the
publisher's own table), `sourced` (secondary), or `estimated` (no source).

**Scope: adults, 18+.** Adolescents are still growing and pass through stages of
incomplete development that produce small measurements for reasons unrelated to
adult frame size.

## 1. Petite classification — two independent axes

Petite is defined here by **frame**, not height. Height is a separate optional
axis. A body can be either, both, or neither.

| Axis | Quantity | Threshold | Meaning | Confidence |
|---|---|---|---|---|
| Frame | Waist circumference | ≤ 26" | Narrowest point of the natural waist | product definition |
| Frame | Underbust (rib) circumference | ≤ 32" | Sets the bra band | product definition |
| Frame | Hip circumference | ≤ 34" | Fullest point of the seat | product definition |
| Frame | Cup index = round(bust − underbust) | ≤ 2 (B) | 1" of bust−band per letter | product definition |
| Height | Stature | ≤ 61" (5'1") | Optional second axis | product definition |
| Height | *Industry's* petite line, for contrast | ≤ 64" (5'4") | Ann Taylor: "5'4" and under". Madewell: 5'3" and under, inseam ≤ 29" | sourced |

### Reference wearer

All four frame criteria met at ordinary height — the case the industry's
height-based petite line misses entirely.

| Measure | Value | Meets frame criterion |
|---|---|---|
| Height | 64.5" (5'4.5") | height axis: no (3.5" above 5'1") |
| Waist | 22" | ✓ (≤26") |
| Hip | 30" | ✓ (≤34") |
| Underbust | 29" | ✓ (≤32") |
| Bust | 31" → span 2" → **A** | ✓ (≤B) |
| Inseam | 31" | leg share 0.481 vs ANSUR II 0.480 |
| Hip drop | **8.0"** | vs ~10" that charts grade |
| Armscye | 11–12" | tops model — not yet used |
| Upper arm | 10" | tops model — not yet used |

### A conflict the data surfaces

The waist ≤ 26" and hip ≤ 34" thresholds together imply an **8" hip drop**.
[Aeropostale's own chart](https://www.aeropostale.com/size-charts/womens-size-chart.html)
pairs a 23.5–24.5" waist (size 00–0) with a 33.5–34.5" hip — a **~10" designed
drop**. The reference wearer measures 22"/30", the same 8" drop, so the
pairing plainly exists; what does not exist is a graded size for it. That is the
finding, not a flaw in the criteria. Consequence: published hip columns are the
least reliable part of any chart for this body, and anything sized to the waist
runs several inches loose through the hip.

## 2. Proportion quantities

| Quantity | Formula | Reference mean | Source | Confidence |
|---|---|---|---|---|
| Leg-length share | inseam ÷ height | **0.480** (SD 0.019 est.) | ANSUR II female: crotch height 78.23 cm ÷ stature 162.9 cm | sourced |
| Waist-height share | waist-to-floor ÷ height | 0.620 (SD 0.015) | No public survey figure found | **estimated** |
| Crotch-to-waist | waist-to-floor − inseam | height × (0.620 − 0.480) = **0.140 × height** | derived from the two above | estimated |
| Waist-to-hip ratio | waist ÷ hip | 0.80 (SD 0.07) | derived | estimated |
| Hip drop | hip − waist | 9.5" (SD 2.5) | back-computed from graded charts (Aeropostale ~10") | estimated |
| Bust span | bust − underbust | 5.0" (SD 1.6) | retail size distribution, not measurement data | estimated |
| Stature | — | 63.5" | CDC NHANES 2021–2023, women 20+ | verified |
| Waist circumference | — | 38.5" | CDC NHANES 2021–2023, women 20+ | verified |

**Why two datasets.** ANSUR II is the only large public survey measuring crotch
height, so all vertical *proportions* come from it — but it samples serving
military personnel, so its girths run lean. NHANES is population-representative,
so all *girths* come from it. Neither has both. Any figure depending on both
inherits that mismatch.

**The weakest link:** waist-height share is `estimated` and it drives every rise
calculation. Measuring waist-to-floor removes it from the chain entirely.

## 3. Bra quantities

| Quantity | Formula | Source | Confidence |
|---|---|---|---|
| Band | underbust rounded to nearest even inch | ThirdLove, Aerie, Pepper all describe this method | verified |
| Cup index | from **bust − underbust**: under 0.5" is below AA, 0.5–1" is AA, 1–2" is A, then one inch per letter | taken off the rib cage, not the rounded band, so the letter does not change with which way the band rounds | product definition |
| Legacy "+4" band | round-to-even(underbust + 4) | the pre-stretch-fabric method still used in stores | sourced |
| Sister size | band ± 2 ⇄ cup ∓ 1 | Pepper publishes this rule explicitly | verified |
| **Footprint** | self-reported S/M/L, independent of volume. Selecting Large **adds a cup letter**, since the tape measures projection and says nothing about area | art class and the Hanes teen t-shirt bra grade it as a third axis; almost nothing else does | sourced |
| Band ease | snug +0", standard +2", relaxed +4" above the rib cage, then walked along the sister family | a band is not the rib cage measurement — bands stretch, so a 30 covers roughly a 28"–32" rib cage | product definition |
| Brand band correction | band − 2 × round(bandRunsIn ÷ 2), cup + that step | CUUP: "runs slim in the band, size up one" | sourced |

**Brand ranges used for the carry/exclude decision**

| Brand | Bands | Cups | Confidence | Source |
|---|---|---|---|---|
| Pepper | 30–42 | AA–B | verified | [fit guide](https://www.wearpepper.com/pages/fit-guide) |
| Aerie | 30–40 | A–DDD | sourced | [bra FAQ](https://www.ae.com/aerie-real-life/2020/02/13/bra-questions-answers-how-to-measure-size-fit/) |
| ThirdLove | 32–48 | AA–I (+ half cups) | sourced | [size chart](https://www.thirdlove.com/pages/bra-size-chart) — their plus-size page says 32–44/AA–H; ranges disagree |
| CUUP | 30–38 | A–G | sourced (fit only) | runs slim in band, size up one |
| art class (Target) | — | — + **S/M/L footprint** | sourced (three-axis sizing only) | verified fit record: 32A Medium, perfect |
| Hanes balconette | — | — | sourced (fit only) | verified fit record: 32A, perfect |
| Little Women, Negative, Natori, Wacoal, SKIMS | — | — | **estimated** | ranges not confirmed |

### The footprint problem, worked

The reference wearer measures underbust 29", bust 31" → span **2.0"** → band 30,
cup **A**. She wears 32A/32AA. The engine derives why without being told:

| Step | Value |
|---|---|
| Computed size | 30A |
| Sister sizes (same volume) | 28B, **32AA** |
| Legacy "+4" method | underbust 29 + 4 → band 34 → bust 31 − 34 = **negative cup**. The method fails outright |
| Footprint | large, against a 2.0" projection — no band/cup pair can express this |
| Consequence | sizing up a band to 32AA holds the same volume on a **wider wire and wider cup**, which is why a 32 works where a 30 does not |

## 4. Bottoms quantities

| Quantity | Formula | Why it matters | Confidence |
|---|---|---|---|
| **Your true high rise** | crotch-to-waist **+ 1.5"** contour allowance | Front rise runs flat down the garment's centre front, following the body contour, so it is *longer* than the vertical crotch-to-waist difference. Calibrated on Madewell Petite Perfect Vintage (10", ≤63" body) and J.Crew petite slim wide (10.75", ≤64") | derived |
| Your mid rise | true high rise × 0.85 | sits between waist and hip | estimated |
| Your low rise | true high rise × **0.60** | sits just above the hip. Calibrated on a verified fit record: a measured 6" front rise against a 10.5" estimated true high rise (0.57), against published specs at 0.62–0.67 | sourced |
| **Rise excess** | brand front rise − target for the rise class it is *closest to* | A low rise is not a failed high rise. Judged against its own class unless the wearer sets a preference | derived |
| Rise class | nearest of {low, mid, high} targets, or the wearer's stated preference | | derived |
| **Predicted waistband gap** | (brand hip − brand waist at your size) − (your hip − your waist) | > 0.75" → back gap once the hip fits | derived |
| Hem | best available inseam − your inseam | > 2" moves the knee break and changes the garment's shape | derived |
| Size choice cost | 3×waist-short + 5×hip-short + 1.2×waist-loose + 1.6×hip-loose | hip weighted hardest: a waistband can be taken in, a hip that won't close can't | design choice |

### Score weighting (bottoms)

Score starts at 100; penalties are continuous, not banded, so near-ties separate.

| Penalty | Slope | Cap |
|---|---|---|
| Rise too tall | 11 pts per inch | 34 |
| Rise too short | 8 pts per inch | 34 |
| Waistband gap beyond 0.25" | 7 pts per inch | 20 |
| Hem beyond 0.5" | 4.5 pts per inch | 22 |
| Size lands at an end of the range | flat 7 | — |
| Size outside the published chart | flat 10, **and the gap penalty is damped to 35%** | — |
| Dedicated petite line | +4 bonus | — |

The gap penalty is damped on extrapolated sizes because the gap is computed from
the very hip figure that has just been declared untrustworthy — penalising it at
full weight would be confident about unreliable data, and a fit record shows it
several inches out.

Rise carries the heaviest weight deliberately: every size in a range shares
nearly the same rise, so it is the one dimension sizing cannot fix.

### Real published garment specs found

| Brand | Rise | Inseam | Confidence |
|---|---|---|---|
| Madewell Petite Perfect Vintage | **10"** | 26.5" | sourced |
| Madewell Petite Wide-Leg | **9.75"** | 27.5" | sourced |
| J.Crew Petite slim wide | **10.75"** | 24" cropped / 28.5" full | sourced |
| Ann Taylor Petite pants | — | ~28.5" (vs 31" regular) | sourced |
| Abercrombie | — | 5 lengths, 2" apart; extra-short in sizes 23–30 only | sourced |
| Aeropostale | — | not published | **estimated** |

### Real published body charts found

| Brand | Anchor | Grade | Confidence |
|---|---|---|---|
| Aeropostale | size 0 = 24.5" waist / 34.5" hip | 1"/size at the small end | **verified** |
| Madewell | size 27 = 28" waist (waist = label + 1) | 1"/size | sourced |
| Abercrombie | sizes 23–37; Curve Love **+2" hip** at the same waist | 1"/size | sourced |

## 5. Fit records — the only ground truth

Nine garments a real wearer owns, with verdicts. Everything else in this
document predicts; these observe. When a record and a prediction disagree, the
record wins. **One wearer — a sample of one, generalising to nobody.** Its value
is catching places the engine is confidently wrong.

| Garment | Size | Verdict | What it changed |
|---|---|---|---|
| Aeropostale super low-rise regular (6" rise, 31" inseam, 27" waistband) | 000 | perfect | Rise is now judged against the class a garment belongs to. Previously scored 4.5" "too short" |
| Aeropostale 000 hip | — | — | Chart extrapolates 32.5"; wearer measures 28". Sizes outside the published chart are now flagged and their gap penalty damped |
| Brandy Melville "one size" | 26 / US 2 | too big | ~26" waist against 22" |
| art class | 32A **Medium** | perfect | Introduced footprint as a third bra axis |
| Hanes balconette | 32A | perfect | Cut, not size, resolves a wide shallow root |
| Standard 32A / 32AA | — | too small | Volume right, footprint wrong |
| H&M tops / dinner tops | XS / XXS | fits | no tops model yet |
| PacSun hoodie | XS | fits, slightly oversized | no tops model yet |
| Cotton On fitted long-sleeve | XXS | perfect | no tops model yet |

Engine reproduction of the one fully-specified record: predicts **Aeropostale
size 000, Super low-rise regular, 31" inseam, "true low rise on you"** — which
is the garment.

## 6. Silhouette geometry

| Quantity | Method | Confidence |
|---|---|---|
| Half-width at each level | Ramanujan ellipse perimeter solved for the semi-axis, at fixed depth:width ratios (bust 0.80, underbust 0.78, waist 0.72, hip 0.72) | derived |
| Crotch height | measured inseam | measured |
| Natural-waist height | measured waist-to-floor, else 0.620 × height | measured / estimated |
| Hip height | crotch + 0.42 × (waist − crotch) | **estimated convention** |
| Bust / underbust / shoulder height | waist + {0.26, 0.17, 0.52} × (height − waist) | **estimated convention** |
| Shoulder half-width | 0.1115 × height (biacromial ≈ 0.223 × stature) | sourced |

The fractional constants in the last three rows are patternmaking convention,
not measurement. They are the parts of the drawing to distrust.

## Sources

- [CDC NHANES body measurements](https://www.cdc.gov/nchs/fastats/body-measurements.htm) — stature, waist, women 20+, 2021–2023
- [ANSUR II summary statistics](https://www.openlab.psu.edu/ansur2/) — crotch height, stature, female sample
- [Aeropostale women's size chart](https://www.aeropostale.com/size-charts/womens-size-chart.html) — waist/hip by size
- [Pepper fit guide](https://www.wearpepper.com/pages/fit-guide) — AA–B range, sister-size rule
- [Aerie bra FAQ](https://www.ae.com/aerie-real-life/2020/02/13/bra-questions-answers-how-to-measure-size-fit/) — 30–40 / A–DDD
- [ThirdLove bra size chart](https://www.thirdlove.com/pages/bra-size-chart) — band/cup range, measurement method
- [Madewell denim guide](https://www.madewell.com/womens/denim/) — petite definition, rises, inseams
- [Abercrombie size chart](https://www.abercrombie.com/shop/us/womens-size-chart) — size range, lengths, Curve Love
- [Ann Taylor size chart](https://www.anntaylor.com/size-chart) — petite inseam vs regular
