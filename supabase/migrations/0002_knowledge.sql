-- Miss Minus: the retrieval corpus (PRD `knowledge_chunks`).
--
-- Holds fit notes and review excerpts the agent may cite (R3). It holds no
-- size-chart numbers: those stay in src/data/*.ts, which the engine reads, so
-- there is exactly one source of truth for any figure the maths uses
-- (docs/miss-minus-phase-0-plan.md section 4).

create table if not exists public.knowledge_chunks (
  id            uuid primary key default gen_random_uuid(),

  -- Where the text came from, for citation. `source_url` may be null for a
  -- first-hand note; `source_label` never is, because an uncitable note is not
  -- usable in an answer.
  source_label  text        not null,
  source_url    text,
  source_kind   text        not null
                  check (source_kind in ('fit_note', 'review', 'brand_doc', 'measured_garment')),

  -- Tags the retriever filters on before ranking (R3: "the category has known
  -- quirks"). brand_id matches `id` in src/data/*Brands.ts; null means the note
  -- is about a category generally rather than one brand.
  brand_id      text,
  category      text        check (category in ('pants', 'bra', 'shirt', 'general')),

  content       text        not null,

  -- 1536, not the model's 3072 default: pgvector cannot build an HNSW index on
  -- a `vector` column above 2000 dimensions. 1536 is a Google-recommended
  -- output size and gemini-embedding-2 auto-normalizes truncated vectors.
  -- Changing this means re-embedding everything, since embedding spaces are not
  -- compatible across models.
  embedding     vector(1536),

  -- Set by scripts/ingest.py so a re-run updates in place instead of inserting
  -- a duplicate. Hash of (source_label, chunk_index, content).
  content_hash  text        not null,

  -- Marks a chunk as derived from an item in the eval TEST split. Phase 4 fails
  -- loudly if any of these exist, per the no-leakage rule.
  eval_test_item boolean    not null default false,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists knowledge_chunks_content_hash_key
  on public.knowledge_chunks (content_hash);

create index if not exists knowledge_chunks_brand_category_idx
  on public.knowledge_chunks (brand_id, category);

-- Cosine distance, matching how the embeddings are normalized.
-- Built after the first ingest is faster, but correctness does not depend on
-- order and an empty-table index keeps this migration self-contained.
create index if not exists knowledge_chunks_embedding_idx
  on public.knowledge_chunks
  using hnsw (embedding vector_cosine_ops);

-- Retrieval helper. SECURITY INVOKER so it cannot be used to read past RLS.
create or replace function public.match_knowledge_chunks(
  query_embedding vector(1536),
  match_count     int default 6,
  filter_brand    text default null,
  filter_category text default null
)
returns table (
  id           uuid,
  content      text,
  source_label text,
  source_url   text,
  brand_id     text,
  category     text,
  similarity   float
)
language sql
stable
security invoker
-- `extensions` is here because pgvector may live there rather than in `public`
-- (see 0001). A function's search_path is fixed at definition time, so leaving
-- it out makes the `<=>` operator below unresolvable even though the
-- `vector(1536)` parameter type resolves fine.
set search_path = public, extensions
as $$
  select
    kc.id,
    kc.content,
    kc.source_label,
    kc.source_url,
    kc.brand_id,
    kc.category,
    1 - (kc.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks kc
  where kc.embedding is not null
    and (filter_brand is null or kc.brand_id = filter_brand)
    and (filter_category is null or kc.category in (filter_category, 'general'))
  order by kc.embedding <=> query_embedding
  limit match_count;
$$;

-- RLS on with no policy for anon/authenticated: the corpus is reachable only
-- through the agent's service-role key. Fit notes are research material whose
-- redistribution rights are narrow (PRD risk table), so this is closed by
-- default rather than open by default.
alter table public.knowledge_chunks enable row level security;
