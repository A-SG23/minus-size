# Evals

Fit cases for Miss Minus, per the evaluation plan in
[`docs/Miss Minus PRD.md`](../docs/Miss%20Minus%20PRD.md).

## Layout

```
evals/
  README.md                      committed
  cases/
    fit_cases.sample.csv         committed: schema + synthetic rows
    private/
      fit_cases.csv              IGNORED: the real cases
  results/                       IGNORED: run output
  run_evals.py                   not written yet
```

`cases/private/` and `results/` are in `.gitignore`, so neither exists on a
fresh clone. Create them before a first run:

```bash
mkdir -p evals/cases/private evals/results
```

## Why the real cases are not committed

Every row carries a real person's body measurements — the author's and, for the
`friend_purchase` rows, other people's. The repo is public and deploys to
Vercel, so a mistake here is permanent and is not ours to make on someone
else's behalf.

`fit_cases.sample.csv` carries the identical 26-column schema with synthetic
rows, so the runner and its tests stay reproducible from a clean clone. Keep the
two schemas in step: if a column is added to the real file, add it to the sample
in the same commit.

## Columns

One case per row, 26 columns.

| Column | Notes |
| --- | --- |
| `case_id` | Stable id, `case_NNN`. Never reuse one after changing a case's answer. |
| `split` | `dev` or `test`. Prompts are tuned on `dev` only. |
| `brand`, `item_name`, `item_url` | `item_url` may be blank; it exists so R1's link-parsing path can be tested. |
| `category` | `pants`, `bra`, `shirt`. |
| `fabric_stretch` | `none`, `some`, `high`. |
| `fit_intent` | How the shopper wants to wear it, e.g. `fitted`, `relaxed`. |
| `height_in`, `inseam_in`, `underbust_in`, `bust_in`, `waist_in`, `hips_in` | Six numeric measurements. |
| `desired_rise` | `low`, `mid`, `high`. Blank for non-bottoms. |
| `breast_shape`, `breast_root_width`, `breast_footprint`, `band_tightness` | Bra-fit inputs. Carried on every row, since band and footprint still inform a shirt's fit. |
| `hidden_answers` | `field: value`, revealed only if Miss Minus asks for it. This is what makes R5 measurable without a person in the loop — the matching input column is left blank on that row. |
| `expected_size` | The single correct answer. Drives exact-size accuracy. |
| `acceptable_sizes` | **Semicolon**-separated, e.g. `000R;00R;000L`. Semicolons avoid CSV quoting. Drives within-one-size accuracy. |
| `expected_alteration` | Blank for none, otherwise e.g. `hem 2 in`. Drives alteration-call accuracy. |
| `difficulty` | Blank for ordinary cases; `missing_info` marks a case built to exercise the clarifying-question path. |
| `label_source` | `purchase` (worn by the author), `friend_purchase` (worn by someone else), `review`, `expert`, `synthetic`. Per the PRD, real purchase outcomes rank above reviews, which rank above expert judgment. |
| `notes` | Anything a future reader needs in order to trust the label. |

The sample file parses under Python's `csv.DictReader`; keep it that way.

## Current coverage

18 cases: 11 dev, 7 test. By category: 9 pants, 8 bra, 1 shirt. By label
source: 13 `purchase`, 5 `friend_purchase`. Three are `missing_info` variants of
an existing case with one input blanked.

The PRD targets 40 to start (25 dev, 15 test) and 100 by December 10, 2026, so
this set is early. Two gaps worth closing first:

- **Bodies.** Most rows repeat one body (64.5 / 31 / 29 / 31 / 22 / 30). The
  PRD's own risk table calls out a one-sided test set; more distinct bodies
  matter more than more items on the same body.
- **Tops.** One shirt case against nine pants and eight bras.

## No leakage

Tune prompts on `dev` only, and never load a `test` case's item into the
knowledge base.
