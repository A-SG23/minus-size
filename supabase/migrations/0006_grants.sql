-- Miss Minus: table privileges.
--
-- RLS decides WHICH ROWS a role may touch. It cannot grant the role the right
-- to touch the table at all — that is a separate GRANT, and without it every
-- query fails with 42501 "permission denied" before a policy is ever consulted.
--
-- Older Supabase projects granted the public schema's tables to anon,
-- authenticated and service_role by default, so this was invisible. Newer ones
-- do not. Relying on that default was a mistake regardless: a table's
-- reachability should be stated by the migration that owns it, not inherited
-- from a project setting that varies.
--
-- Nothing here is granted to `anon`. The browser bundle talks to the engine,
-- never to Postgres.

grant usage on schema public to authenticated, service_role;

-- -- service_role ------------------------------------------------------------
-- The agent's key. Bypasses RLS, so these grants are the only limit on it, and
-- each is the minimum that role's job needs.

-- Read by the retriever; written by scripts/ingest.py, which upserts on a
-- content hash and prunes notes that no longer exist.
grant select, insert, update, delete on public.knowledge_chunks to service_role;

-- The agent reads and writes profiles server-side.
grant select, insert, update, delete on public.user_profiles   to service_role;

-- Written when a recommendation is made, read when one is reviewed.
grant select, insert, update, delete on public.recommendations to service_role;
grant select, insert, update, delete on public.fit_feedback    to service_role;

-- Loaded and scored by the Phase 4 eval runner.
grant select, insert, update, delete on public.eval_cases      to service_role;

grant execute on function public.match_knowledge_chunks(vector, int, text, text)
  to service_role;

-- -- authenticated -----------------------------------------------------------
-- A signed-in person, once auth is wired up. RLS narrows every one of these to
-- their own rows; the grant only says the table is reachable.

grant select, insert, update, delete on public.user_profiles to authenticated;

-- Read-only: a recommendation is written by the agent, not by the person it is
-- for, so there is no insert policy and therefore no insert grant.
grant select                         on public.recommendations to authenticated;

-- Feedback is the one thing a person creates directly.
grant select, insert, update         on public.fit_feedback    to authenticated;

-- knowledge_chunks and eval_cases are deliberately absent. The corpus holds
-- research material with narrow redistribution rights, and eval_cases holds
-- real body measurements; both are reachable only through the service role.
