# Fit notes

What Miss Minus retrieves and cites (PRD R3). Each file is one garment or one
observation, in Markdown with a YAML front matter header.

`scripts/ingest.py` reads every `.md` here except this one, chunks it, embeds
it, and upserts it into `knowledge_chunks`. Re-running is safe: chunks are keyed
by a hash of their content, so an unchanged note updates in place.

## Front matter

```yaml
---
source_label: PacSun Low Rise, size 22, measured off an owned pair
source_url: https://example.com/chart        # optional; omit for first-hand
source_kind: measured_garment                 # fit_note | review | brand_doc | measured_garment
brand_id: pacsun                              # optional; must match src/data/*Brands.ts
category: pants                               # pants | bra | shirt | general
eval_test_item: false                         # must stay false
---
```

`source_label` is required and is shown to a reader as the citation, so keep it
short and specific. A note that cannot be cited cannot be used in an answer, and
`ingest.py` fails loudly on a malformed header rather than skipping the file.

`eval_test_item: true` is refused at ingest. A test-split item in the corpus
would leak the answer into the thing meant to be measuring it.

## Writing one that is actually useful

The retriever hands these to a model that has already been given the engine's
numbers. A note earns its place by saying something the engine cannot compute.

- **Lead with measurements.** Laid-flat waistband doubled, hip, front rise,
  inseam. These are the numbers brands do not publish for their smallest sizes,
  which is the whole reason the corpus exists.
- **Say where a rise actually sits**, on a named body. "6" sits at the hip bone
  on a 5'4.5" wearer" is usable; "runs low" is not.
- **Distinguish a preference from a fault.** "Would prefer 6 inches" is not the
  same as "does not fit", and an answer that conflates them misleads.
- **Name the style, not the brand.** Two PacSun styles both sold as low rise
  measure 7" and 8.5". Brand-level rise claims are close to meaningless.
