-- Miss Minus: extensions.
--
-- pgvector is created in `public` rather than Supabase's `extensions` schema so
-- that the bare type name `vector(1536)` resolves without depending on each
-- role's search_path. If this project already has pgvector in `extensions`,
-- `if not exists` makes this a no-op and the type is already resolvable.

create extension if not exists vector with schema public;

-- gen_random_uuid() for primary keys.
create extension if not exists pgcrypto with schema public;
