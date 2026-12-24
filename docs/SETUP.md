# Setting up Miss Minus locally

Phase 1 built the data layer and the engine client. This is how to make them
live. Everything here runs on free tiers.

> Read this rendered, not as plain text — in VS Code, `Cmd+Shift+V` opens the
> markdown preview. Indented blocks below are shell commands; tables are tables.

One command tells you where you stand at any point:

```bash
.venv/bin/python scripts/doctor.py
```

It checks all nine live dependencies and prints one line each. It prints no
secret values — hostnames, counts and dimensions only — so its output is safe to
paste into a chat or an issue.

---

## 1. Run the migrations

Open `supabase/run_all.sql`, select all, and paste it into the Supabase SQL
Editor as one query. That file is all five migrations concatenated in order and
wrapped in a transaction, so it is one paste rather than five and the order
cannot go wrong. It ends with a query that prints the five tables and their RLS
state, so you see whether it worked without running anything else.

To copy it straight to the clipboard instead of opening it:

    pbcopy < supabase/run_all.sql

Every statement is `if not exists` or `create or replace`, so running it a
second time is safe — that is also how you apply a later change.

It is generated from the numbered files, which stay the source of truth:

| File | Creates |
|---|---|
| `supabase/migrations/0001_extensions.sql` | `vector`, `pgcrypto` |
| `supabase/migrations/0002_knowledge.sql` | `knowledge_chunks`, the HNSW index, `match_knowledge_chunks` |
| `supabase/migrations/0003_users.sql` | `user_profiles`, with RLS keyed to `auth.uid()` |
| `supabase/migrations/0004_recommendations.sql` | `recommendations`, `fit_feedback` |
| `supabase/migrations/0005_eval_cases.sql` | `eval_cases`, service-role only |
| `supabase/migrations/0006_grants.sql` | Table privileges for `service_role` and `authenticated` |

Order matters: 0002 cannot create a `vector` column before 0001 installs the
extension. After editing any of them, regenerate with:

    ./scripts/build-migration.sh

## 2. Fill in `.env`

```bash
cp .env.example .env
```

`.env` is gitignored and must stay that way. Five values are required; the file
says where each lives in the dashboard. Two are easy to get wrong:

**`DATABASE_URL` — use the session pooler.** Supabase offers three Postgres
endpoints and only one suits us:

| Endpoint | Host and port | Verdict |
|---|---|---|
| Session pooler | `...pooler.supabase.com:5432` | **Use this.** Reachable over IPv4, full prepared-statement support. |
| Transaction pooler | `...pooler.supabase.com:6543` | Works — the agent detects `:6543` and turns prepared statements off — but it is the slower path. |
| Direct | `db.<project>.supabase.co:5432` | IPv6 only without the paid IPv4 add-on. On a free project this usually will not resolve, from a laptop or from Render. |

The password in that URL is the **database** password, not the service-role key.
Reset it under Settings → Database if you did not save it.

**`SUPABASE_SERVICE_ROLE_KEY`** bypasses Row Level Security on every table,
including `user_profiles` and `eval_cases`. Server-side only. If it ever reaches
a browser, a log or a commit, rotate it immediately.

## 3. Point `ENGINE_BASE_URL` somewhere real

The Python agent calls the TypeScript engine over HTTP. Two ways to give it one:

**Locally, no account needed:**

```bash
npm run engine:dev          # http://127.0.0.1:3000/api/engine
```

Then set `ENGINE_BASE_URL=http://127.0.0.1:3000`. This serves the same
`api/engine.ts` that Vercel runs — Vite compiles it per request, so an edit takes
effect without a restart. It binds to loopback only.

**Deployed:** the production site's engine, `https://minus-size.vercel.app`. Not
a preview URL: previews sit behind Vercel's login, so a call from a server gets
a redirect to the sign-in page instead of the engine. Hosting the agent itself
is in [DEPLOY.md](DEPLOY.md).

## 4. Load the fit notes

```bash
.venv/bin/python scripts/ingest.py --dry-run   # see the chunks first
.venv/bin/python scripts/ingest.py
```

Re-running is safe: chunks are keyed by a content hash, so an unchanged note
updates in place rather than inserting a duplicate. Notes flagged
`eval_test_item: true` are refused outright, which is the no-leakage rule from
the PRD enforced at ingest rather than at scoring.

Right now `data/fit_notes/` holds one example note. The corpus grows as notes are
written; `docs/DATA-REQUESTS.md` lists what is still missing.

## 5. Check

```bash
.venv/bin/python scripts/doctor.py
```

Nine green lines means the agent's dependencies are live and Phase 2 can be
built against real infrastructure.

---

## What the doctor checks, and why each one is separate

| Check | Catches |
|---|---|
| `settings` | A missing or malformed env var, and which Postgres endpoint you chose |
| `gemini embeddings` | A bad API key, and a model returning a width other than the 1536 the schema declares |
| `supabase tables` | A migration that was skipped or run out of order |
| `match_knowledge_chunks` | The RPC missing, or declared at the wrong vector width |
| `eval leakage` | A test-split item that reached the corpus |
| `postgres + pgvector` | `DATABASE_URL` being wrong even though the REST API works — the checkpointer does not go through PostgREST, so one does not prove the other |
| `row level security` | A table left open. The service-role key bypasses RLS, so no amount of API testing would notice; only a catalogue read does. |
| `table grants` | A table RLS protects correctly but no role can reach, which fails with 42501 before a policy is consulted |
| `engine reachable` | The engine not deployed, or `ENGINE_BASE_URL` pointing at the app instead of the API |
| `engine round trip` | A deployed engine that is behind this branch, by asserting the verified records: body_1 → bra 32A, Aeropostale 000 |

## A note for Phase 2: the qualitative bra fields are all-or-nothing

Measured while wiring this up. With body_1's six required numbers alone the
engine returns **30A**. The wearer's verified bras are **32A**, and the engine
gets there only when `bandFit` and `breastFootprint` are *both* supplied:

| Given | Engine says |
|---|---|
| the six numbers | 30A |
| the six + `bandFit: relaxed` | 32AA |
| the six + `breastFootprint: large` | 30B |
| the six + both | **32A** ✓ |

The engine is not wrong — it is honouring its inputs. But it means a caller that
collects one qualitative field and not the other lands further from the truth
than one that asks for neither. The agent gets at most two clarifying questions
(PRD R5), so for bras both have to go in the same question, or neither should be
asked. `src/engine/__tests__/golden.test.ts` locks all four rows.
