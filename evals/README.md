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

`fit_cases.sample.csv` carries the identical 27-column schema with synthetic
rows, so the runner and its tests stay reproducible from a clean clone. Keep the
two schemas in step: if a column is added to the real file, add it to the sample
in the same commit.

## Columns

One case per row, 27 columns.

| Column | Notes |
| --- | --- |
| `case_id` | Stable id, `case_NNN`. Never reuse one after changing a case's answer. |
| `split` | `dev` or `test`. Prompts are tuned on `dev` only. |
| `brand`, `item_name`, `item_url` | `item_url` may be blank; it exists so R1's link-parsing path can be tested. |
| `category` | `pants`, `bra`, `shirt`. |
| `fabric_stretch` | `none`, `some`, `high`. |
| `fit_intent` | How the shopper wants to wear it, e.g. `fitted`, `relaxed`. |
| `body_id` | `body_N`, one per unique set of the six numeric measurements. Lets accuracy be reported per body, so a number driven by one body is visible rather than hidden. Assign a new id the moment any of the six differs. |
| `height_in`, `inseam_in`, `underbust_in`, `bust_in`, `waist_in`, `hips_in` | Six numeric measurements. These describe the **body**, never the garment: a 33" garment inseam on a 31" body inseam belongs in `item_name` and `expected_alteration`, not here. |
| `desired_rise` | `low`, `mid`, `high`. Blank for non-bottoms. |
| `breast_shape`, `breast_root_width`, `breast_footprint`, `band_tightness` | Bra-fit inputs. Carried on every row, since band and footprint still inform a shirt's fit. |
| `hidden_answers` | `field: value`, revealed only if Miss Minus asks for it. This is what makes R5 measurable without a person in the loop — the matching input column is left blank on that row. |
| `expected_size` | The single correct answer. Drives exact-size accuracy. |
| `acceptable_sizes` | **Semicolon**-separated, e.g. `000R;00R;000L`. Semicolons avoid CSV quoting. Drives within-one-size accuracy. |
| `expected_alteration` | `none` when nothing is needed, otherwise e.g. `hem 2 in`. Drives alteration-call accuracy. Blank means **not yet labelled** and is excluded from the metric, so it is not the same as `none`. A hem depends on which length was bought, so put that length in `item_name` — the agent sees `item_name` and does not see `notes`. |
| `difficulty` | Blank for ordinary cases; `missing_info` marks a case built to exercise the clarifying-question path. |
| `label_source` | `purchase` (worn by the author), `friend_purchase` (worn by someone else), `review`, `expert`, `synthetic`. Per the PRD, real purchase outcomes rank above reviews, which rank above expert judgment. |
| `notes` | Anything a future reader needs in order to trust the label. |

The sample file parses under Python's `csv.DictReader`; keep it that way.

## Current coverage

18 cases: 11 dev, 7 test. By category: 9 pants, 8 bra, 1 shirt. By label
source: 13 `purchase`, 5 `friend_purchase`. Three are `missing_info` variants of
an existing case with one input blanked.

By body: 13 on `body_1`, 3 on `body_2`, 2 on `body_3`. `expected_alteration` is
labelled on 15 of 18; the three friend-purchase bottoms (`case_010`, `case_012`,
`case_013`) are unlabelled because the length bought is not on record.

The PRD targets 40 to start (25 dev, 15 test) and 100 by December 10, 2026, so
this set is early. Three gaps worth closing first:

- **Bodies.** 13 of 18 rows are `body_1`, and only three bodies appear in all.
  The PRD's own risk table calls out a one-sided test set; more distinct bodies
  matter more than more items on the same body. (`body_id` is the whole reason
  this gap can be stated here without quoting anyone's measurements.)
- **Tops.** One shirt case against nine pants and eight bras.
- **Effective sample size.** Five groups share body, brand and expected size, so
  18 rows are closer to 11 independent predictions and one systematic error can
  cost four cases at once. The `missing_info` variants are deliberate; just do
  not read 18 as 18 when quoting a percentage.

## No leakage

Tune prompts on `dev` only, and never load a `test` case's item into the
knowledge base.

Splits currently divide **rows**, not bodies: `body_1` and `body_2` each appear
in both `dev` and `test`, so tuning on `dev` sees answers for bodies that `test`
asks about again. Generalising to an unseen body is the real task, so split on
`body_id` once there are enough bodies to afford it.
