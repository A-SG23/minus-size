---
# Front matter. Every key below that is not marked optional is required —
# ingest.py fails loudly on a malformed header rather than skipping the file,
# because a note that cannot be cited cannot be used in an answer.

# How this note is credited in an answer. Keep it short; it is shown to a reader.
source_label: Aeropostale Super Low-Rise Regular, measured off an owned pair
# Optional. A link if one exists; omit for a first-hand measurement.
source_url: https://www.aeropostale.com/size-charts/womens-size-chart.html
# One of: fit_note | review | brand_doc | measured_garment
source_kind: measured_garment
# Optional. Must match an `id` in src/data/bottomBrands.ts or braBrands.ts.
# Omit for a note about a category in general rather than one brand.
brand_id: aeropostale
# One of: pants | bra | shirt | general
category: pants
# Optional, defaults to false. Must stay false: ingest.py refuses to load a note
# flagged true, because a test-split item in the corpus would leak the answer.
eval_test_item: false
---

The super low-rise regular runs a 6" front rise and a 31" inseam at size 000,
measured flat on an owned pair. The waistband measures 27" and sits just above
the hip rather than at the natural waist, so the rise figure should be read as a
deliberate low rise and not as a short high rise.

This is the distinction worth carrying into any answer about this style. A body
whose natural waist sits 10" above the crotch will read a 6" rise as sitting 4"
below the waist. That is what a low rise is supposed to do, so a wearer who
wants a low rise should hear that it fits, not that it falls short.

Aeropostale stocks a 000 on essentially every jean, but its published chart does
not list a waist and hip for that size. A graded estimate puts the 000 hip near
32.5", and a first-hand fit record says that is several inches too generous. When
answering about a 000, say the waist and hip are estimated and lean on the
garment measurement above instead of the chart.

The wide-leg cuts in this line run a 29.5" inseam against the regular's 31". On a
31" inseam that wears short by an inch and a half, and there is no hem to let
down, so the honest answer is that the length reads cropped rather than that it
needs altering.
