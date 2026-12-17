-- Miss Minus: eval cases, so CI can run them without the CSV being committed.
--
-- This mirrors evals/cases/private/fit_cases.csv, which is gitignored because
-- every row carries a real person's body measurements — the author's and, for
-- the friend_purchase rows, other people's. The repo is public and deploys to
-- Vercel.
--
-- This table is therefore CLOSED: RLS is on and no policy is granted to anon or
-- authenticated, so it is reachable only with the service-role key held by CI
-- and the eval runner. Nothing in the app reads it.

create table if not exists public.eval_cases (
  case_id             text primary key,
  split               text not null check (split in ('dev', 'test')),

  -- One id per unique set of the six numeric measurements. Lets accuracy be
  -- reported per body, so a figure resting on one person is visible rather than
  -- hidden. Splitting on this, instead of on rows, is the goal once there are
  -- enough bodies to afford it.
  body_id             text not null,

  brand               text not null,
  item_name           text not null,
  item_url            text,
  category            text not null check (category in ('pants', 'bra', 'shirt')),

  -- Item-level override of the brand's own stretch figure: a brand can sell
  -- both rigid and stretch denim. agent/tools/engine.py pins the mapping from
  -- these three words to inches.
  fabric_stretch      text check (fabric_stretch in ('none', 'some', 'high')),
  fit_intent          text,

  -- The body. These describe the BODY, never the garment: a 33" garment inseam
  -- on a 31" body inseam belongs in item_name and expected_alteration.
  height_in           numeric(5, 2) not null,
  inseam_in           numeric(5, 2) not null,
  underbust_in        numeric(5, 2) not null,
  bust_in             numeric(5, 2) not null,
  waist_in            numeric(5, 2) not null,
  hips_in             numeric(5, 2) not null,

  desired_rise        text check (desired_rise in ('low', 'mid', 'high', 'any')),
  breast_shape        text check (breast_shape in ('shallow', 'average', 'full-on-top', 'full-on-bottom')),
  breast_root_width   text check (breast_root_width in ('narrow', 'average', 'wide')),
  breast_footprint    text check (breast_footprint in ('small', 'medium', 'large')),
  band_tightness      text check (band_tightness in ('snug', 'standard', 'relaxed')),

  -- "field: value" pairs, revealed only if Miss Minus asks. This is what makes
  -- R5 measurable with no person in the loop; the matching input column above
  -- is left null on such a row.
  hidden_answers      text,

  expected_size       text not null,
  -- Semicolon-separated, e.g. '000R;00R;000L'.
  acceptable_sizes    text not null,

  -- NULL means "not yet labelled" and is EXCLUDED from alteration accuracy.
  -- 'none' means "nothing needed" and counts as a negative. The two are not the
  -- same, and conflating them scores unlabelled rows as false negatives.
  expected_alteration text,

  difficulty          text,
  label_source        text not null
                        check (label_source in ('purchase', 'friend_purchase', 'review', 'expert', 'synthetic')),
  notes               text,

  updated_at          timestamptz not null default now(),

  constraint eval_cases_expected_in_acceptable
    check (position(expected_size in acceptable_sizes) > 0)
);

create index if not exists eval_cases_split_idx on public.eval_cases (split);
create index if not exists eval_cases_body_idx  on public.eval_cases (body_id);

alter table public.eval_cases enable row level security;

revoke all on public.eval_cases from anon, authenticated;
