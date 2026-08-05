# minus size

Fit matching by frame and proportion rather than by height.

The industry treats petite as a height band — a shortened block for 5'3"–5'4"
and under. That is the wrong axis. **Petite is a frame**: a 24" waist, a 32" rib
cage, a hip at or under the threshold, a B cup or under. It can arrive at any
height. **Petite height** (5'1" and under) is a separate, optional axis. This
tool measures both, keeps them apart, and ranks brands against your actual
proportions.

Scope: **adults, 18+.** Adolescents are still growing, and small measurements
during development do not indicate a petite adult frame.

> **Prototype.** Figures carry a per-brand confidence level — `verified` (from
> the publisher's own table), `sourced` (secondary), `estimated` (no source).
> See [docs/QUANTITIES.md](docs/QUANTITIES.md) for every quantity, its formula
> and its source.

## Run it

```bash
npm install
npm run dev
```

## What's here

| Path | What it is |
|---|---|
| `src/engine/petite.ts` | The frame criteria, the separate height axis, and the conflicts between them |
| `src/engine/proportions.ts` | Ratios, z-scores against a population reference, and which industry blocks a body does or does not fall inside |
| `src/engine/silhouette.ts` | Measurements → to-scale front-view geometry. Widths solved as ellipses from each circumference |
| `src/engine/bra.ts` | Modern-method band/cup, the legacy "+4" size for contrast, sister sizes, brand-corrected recommendations |
| `src/engine/bottoms.ts` | Front-rise derivation, waistband-gap prediction, brand ranking |
| `src/engine/reference.ts` | Population stats (ANSUR II + NHANES), the three sizing blocks, the rise contour allowance |
| `src/data/` | Brand data, each entry carrying its confidence level and what was actually confirmed |
| `docs/QUANTITIES.md` | **Every quantity, formula, reference value and source** |
| `docs/PRODUCT.md` | Thesis, competitive gap, roadmap, case-study structure, known limits |

## The two ideas the engine is built around

**Your true high rise is derivable.** Front rise is measured flat down the
garment's centre front, so it maps onto crotch-to-waist on the body plus a
contour allowance (1.5", calibrated against Madewell Petite Perfect Vintage at
10" and J.Crew petite slim wide at 10.75"). That number is knowable from
measurements and is the one brands never publish on a body chart. The bottoms
ranking weights it heaviest: a waist an inch off can be altered, a rise cut for
a longer torso cannot, because every size in a range shares nearly the same rise.

**Waistband gap is predictable.** A brand's designed hip drop is `hip − waist` at
a given size. When it exceeds yours, the waistband gaps at the back once the hip
fits — computable before purchase, from public size-chart data.

## Stack

Vite + React + TypeScript, no backend. Brand data is local TypeScript so the
schema is typechecked. Charts are hand-built SVG on a colourblind-validated
palette; the whole app is light/dark aware.
