-- Miss Minus: user profiles (PRD `user_profiles`, R8).
--
-- These rows are body measurements. They are the most sensitive data in the
-- project, so this table is closed by default and every policy below is keyed
-- to auth.uid(): a signed-in person reaches their own row and no other.
--
-- Passwords are a stated non-goal; Supabase anonymous sign-in still issues a
-- real auth.uid(), which is what makes RLS meaningful here without accounts.

create table if not exists public.user_profiles (
  -- Equal to auth.uid(). One profile per identity, enforced by the PK.
  user_id            uuid primary key references auth.users (id) on delete cascade,

  -- The six measurements the engine requires. Inches.
  height_in          numeric(5, 2) not null,
  underbust_in       numeric(5, 2) not null,
  bust_in            numeric(5, 2) not null,
  waist_in           numeric(5, 2) not null,
  hip_in             numeric(5, 2) not null,
  inseam_in          numeric(5, 2) not null,

  -- The optional five. Together with the six above these are the "11
  -- measurements" the PRD refers to.
  breast_shape       text check (breast_shape in ('shallow', 'average', 'full-on-top', 'full-on-bottom')),
  root_width         text check (root_width in ('narrow', 'average', 'wide')),
  breast_footprint   text check (breast_footprint in ('small', 'medium', 'large')),
  band_fit           text check (band_fit in ('snug', 'standard', 'relaxed')),
  rise_preference    text check (rise_preference in ('low', 'mid', 'high', 'any')),

  -- Genuinely optional extras the engine accepts.
  waist_to_floor_in  numeric(5, 2),
  armscye_in         numeric(5, 2),
  upper_arm_in       numeric(5, 2),

  -- Brand ids the wearer says fit them. Boosts ranking; never invents a size.
  trusted_brand_ids  text[] not null default '{}',

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- Same sanity bounds as api/_schema.ts, to catch centimetres stored as
  -- inches. Not a judgement about any body: a real measurement outside these is
  -- a bug in the caller.
  constraint user_profiles_plausible_inches check (
    height_in    between 36 and 96 and
    underbust_in between 18 and 60 and
    bust_in      between 20 and 70 and
    waist_in     between 18 and 70 and
    hip_in       between 20 and 80 and
    inseam_in    between 18 and 45
  ),
  -- The bust is measured over the rib cage, so it cannot be smaller.
  constraint user_profiles_bust_not_below_underbust check (bust_in >= underbust_in)
);

alter table public.user_profiles enable row level security;

drop policy if exists "read own profile" on public.user_profiles;
create policy "read own profile"
  on public.user_profiles for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "insert own profile" on public.user_profiles;
create policy "insert own profile"
  on public.user_profiles for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "update own profile" on public.user_profiles;
create policy "update own profile"
  on public.user_profiles for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "delete own profile" on public.user_profiles;
create policy "delete own profile"
  on public.user_profiles for delete
  to authenticated
  using (auth.uid() = user_id);
