# Size charts

Brand size charts as they were handed over, one JSON file per brand. This is
the record of **what each brand actually published**, kept apart from what the
engine computes with.

## Where each kind of data lives

| | What it holds | Who reads it |
|---|---|---|
| `data/size_charts/*.json` | Brand charts, transcribed as given, with where they came from and the wearer's own annotations | People, and the tests below |
| `src/data/bottomBrands.ts`, `src/data/braBrands.ts` | The engine's working numbers: one anchor size plus a grade for bottoms, a measurement table or band/cup range for bras | The engine |
| `data/fit_notes/*.md` | Wear experience: measured garments, how a size actually fit | The agent, by retrieval, and cited in answers |

A chart lands here first. The engine data is then made to agree with it, and
`src/data/__tests__/sizeCharts.test.ts` fails if the two ever drift apart.

## The one rule

**A garment measurement never goes into a body field.**

`waistIn` and `hipIn` in the engine are the body a size is cut for. A
waistband laid flat and doubled is the garment. Revice's "top jean
circumference" of 30" on a size 23 is a waistband; written into `waistIn` it
would tell a 22" waist it is a 30". Every chart here says which it is in a
`measures` field: `body` or `garment`.

## What is in each file

- `brand_id`: the id in `src/data/*Brands.ts`.
- `received` and `provided_by`: when and from where.
- `body_chart` or `garment_chart` (bottoms): the published rows. Ranges stay
  ranges. Where Aeropostale prints `00-0` against `23.5-24.5"`, the first value
  belongs to the first size.
- `styles` (bottoms): per-garment specs. `published` is what the listing says;
  `measured` and `worn` are the wearer's own figures. `engine_uses` says which
  one the engine took, because they disagree. Aeropostale lists a 32.5" regular
  inseam that washes down to 31".
- `size_tables` (bras): one per product. `kept` and `dropped` record which
  columns were transcribed and why.
- `wearer_notes`: the wearer's annotations, close to verbatim. These outrank
  the brand's own figures where they conflict.
- `reading` and `engine_use`: how the chart was interpreted. Anything here is
  an inference, not something the brand printed.

## Adding a chart

Paste it in and say which product it came from. If you are not sure whether a
number is the body or the garment, say so; `unconfirmed` exists for that.
