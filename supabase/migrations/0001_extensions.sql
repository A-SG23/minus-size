-- Miss Minus: extensions.
--
-- pgvector may already exist in Supabase's `extensions` schema: new projects
-- ship with it there. When it does, `create extension if not exists ... with
-- schema public` is a NO-OP — it does not move the extension — so the `vector`
-- type and its operators stay in `extensions`.
--
-- That difference is invisible in the SQL Editor, whose search_path includes
-- `extensions`, and then bites inside a function that pins its own search_path:
-- the column type `vector(1536)` resolves but the `<=>` operator does not.
--
-- So nothing here assumes a schema. The search_path below covers both layouts,
-- and `match_knowledge_chunks` in 0002 pins the same pair for the same reason.
-- A schema named in search_path that does not exist is ignored, so this is safe
-- on a project where pgvector lives in `public`.

set search_path = public, extensions;

create extension if not exists vector;

-- gen_random_uuid() for primary keys.
create extension if not exists pgcrypto;
