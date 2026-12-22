-- Miss Minus: what was recommended, and whether it fitted
-- (PRD `recommendations` and `fit_feedback`, R9 and R10).

create table if not exists public.recommendations (
  id              uuid primary key default gen_random_uuid(),

  -- Null for a signed-out trial. ON DELETE SET NULL keeps the accuracy record
  -- while honouring a profile deletion, since nothing here identifies a person
  -- once the link is gone.
  user_id         uuid references auth.users (id) on delete set null,

  -- What was asked.
  request_text    text   not null,
  brand_id        text,
  item_name       text,
  item_url        text,
  category        text   check (category in ('pants', 'bra', 'shirt', 'general')),

  -- What was answered (R4). `size` is chosen from engine-ranked candidates
  -- only; `engine_payload` is what the engine actually returned, kept so an
  -- answer can be re-audited against the engine version that produced it.
  size            text   not null,
  confidence      text   not null check (confidence in ('low', 'medium', 'high')),
  alteration_note text,
  reasons         text[] not null default '{}',
  sources         jsonb  not null default '[]'::jsonb,
  engine_payload  jsonb,

  -- Observability (R10) and the median-response-time metric.
  questions_asked smallint not null default 0 check (questions_asked between 0 and 2),
  latency_ms      integer,
  model           text,

  created_at      timestamptz not null default now()
);

create index if not exists recommendations_user_idx
  on public.recommendations (user_id, created_at desc);

create index if not exists recommendations_brand_idx
  on public.recommendations (brand_id);

create table if not exists public.fit_feedback (
  id                uuid primary key default gen_random_uuid(),
  recommendation_id uuid not null references public.recommendations (id) on delete cascade,
  user_id           uuid references auth.users (id) on delete set null,

  outcome           text not null check (outcome in ('too_small', 'fit', 'too_big')),
  note              text,

  created_at        timestamptz not null default now(),

  -- One verdict per recommendation; a change of mind updates it.
  constraint fit_feedback_one_per_recommendation unique (recommendation_id)
);

create index if not exists fit_feedback_outcome_idx
  on public.fit_feedback (outcome);

alter table public.recommendations enable row level security;
alter table public.fit_feedback   enable row level security;

-- A person may read their own history and leave feedback on their own
-- recommendation. Writes to `recommendations` come from the agent's
-- service-role key, so no insert policy is granted here: the row's contents
-- must stay the engine's and the agent's account of what happened, not
-- something a client can assert.
drop policy if exists "read own recommendations" on public.recommendations;
create policy "read own recommendations"
  on public.recommendations for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "read own feedback" on public.fit_feedback;
create policy "read own feedback"
  on public.fit_feedback for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "insert own feedback" on public.fit_feedback;
create policy "insert own feedback"
  on public.fit_feedback for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.recommendations r
      where r.id = recommendation_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "update own feedback" on public.fit_feedback;
create policy "update own feedback"
  on public.fit_feedback for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
