# Miss Minus — Phase 0 plan

No code. This proposes the architecture, answers the PRD's open questions where
the repo already settles them, and lists every file later phases will touch.

Verified against current docs on 2026-12-16; version findings are at the end.

## 1. How the engines work today

All four engines are in `src/engine/` and are **pure TypeScript functions**:
no `window`, no `document`, no `fetch`, no `localStorage`, and every
cross-file import is `import type`. Brand data is never imported by an engine —
it is passed in as an argument. That is the ideal shape for wrapping as a tool,
and it is why section 2 recommends calling them rather than porting them.

The call chain, all synchronous and in-browser ([src/App.tsx](../src/App.tsx)):

```
Measurements                     (11 fields, src/engine/types.ts:17)
  → computeProfile(m)            → ProportionProfile
  → recommendBras(profile, BRA_BRANDS, trustedIds?)      → BraResult
  → recommendBottoms(profile, BOTTOM_BRANDS, trustedIds?) → BottomsResult
  → assessPetite(m, bras.recommended)                     → PetiteAssessment
```

`Measurements` is 6 required numbers (`heightIn`, `underbustIn`, `bustIn`,
`waistIn`, `hipIn`, `inseamIn`) and 8 optional fields. The eval CSV's 11
measurement columns map onto the 6 required plus `breastShape`, `rootWidth`,
`breastFootprint`, `bandFit` and `risePreference`.

**The engines already compute the alteration.** `BottomMatch.hemIn` is
documented as "Inches that would need to come off the hem"
([types.ts:301](../src/engine/types.ts#L301)). R4's alteration note is therefore
an engine output the agent reads, not something the LLM reasons about — which is
exactly the split the PRD asks for. `BottomMatch` also carries `waistGapIn`,
`riseClass`, `riseExcessIn`, `riseSits`, `bestInseam`, `reasons` and `cautions`,
so most of the structured answer already exists.

**Deploy today:** a Vite SPA, React 18, two runtime dependencies, no
`vercel.json`, no backend, no API routes. Vercel builds `npm run build` and
serves `dist/`.

## 2. Decision: the engine stays TypeScript

This is the decision everything else hangs off, so it is first.

The PRD specifies a Python FastAPI service. The engines are ~1,900 lines of
TypeScript plus ~700 lines of brand data. The ground rule is "never change their
logic" — and a Python port is a reimplementation, which is the one thing most
likely to change it. Two copies of the rise maths would drift, and the eval set
would stop telling us which copy is wrong.

| Option | Verdict |
| --- | --- |
| **A. Call the TS engine over HTTP** | **Recommended.** One source of truth. Keeps the PRD's Python/LangGraph stack. Costs one network hop. |
| B. Port the engines to Python | Rejected. ~1,900 lines reimplemented; silent drift; doubles the maintenance of every future brand. |
| C. Build the agent in LangGraph.js | Viable and simpler, but abandons the PRD's stated stack and the Supabase/pgvector Python tooling. Worth revisiting only if the hop proves painful. |

**Proposed shape.** The engine is exposed as a Node serverless function in the
*existing* Vercel project, beside the React app (`api/engine.ts`). It imports
`src/engine/*` directly, so the browser and the agent run the same code from the
same commit. The agent calls it as a typed tool with a Pydantic-validated
request and response, which is the "typed tool" boundary R2 asks for.

This adds no new hosting for the engine, since that Vercel project already
exists.

## 3. Decision: where the agent service runs

Vercel Hobby functions now allow **300 s** (the old 10 s and 60 s figures are
stale). An agent run targeting ≤ 10 s fits that easily, so **time is not the
deciding factor** — which is worth stating, because the PRD assumed it might be.

The deciding factors are the other two:

- LangGraph's Postgres checkpointer wants durable connections. Serverless plus
  Postgres means going through Supabase's transaction pooler and accepting its
  constraints (no prepared statements, which `psycopg` uses by default).
- Cold starts land on the first request of a session, which is the one a user is
  waiting on.

**Recommendation:** run FastAPI + LangGraph as a single small container
(Render, Fly or Railway), with the React app and `api/engine.ts` staying on
Vercel. One process, persistent connections, no cold start.

**Fallback if you would rather stay all-Vercel:** Python functions, with the
checkpointer pointed at the transaction pooler and prepared statements
disabled. Workable, slower, more moving parts.

## 4. Decision: reuse the existing brand data, no `size_charts` table

**Answer: reuse it. Phase 1 should not create `size_charts`.**

`src/data/braBrands.ts` (19 brands) and `src/data/bottomBrands.ts` (12 brands)
are not flat charts. They carry per-style front rises, per-style
`inseamOptions`, `publishedLabels` vs `sizeLabels` (a published chart row is not
the same thing as a stocked size — a distinction this repo learned the hard
way), `stretchIn`, `confidence` tiers and `sourceNote` provenance. The engines
read that structure directly.

Flattening it into SQL would discard the per-style structure the maths depends
on, and would create a second source of truth that the engine does not read —
decorative at best, contradictory at worst.

Instead, `api/engine.ts` returns the chart rows and the `sourceNote` it actually
used, so the agent can cite them (user story 4) with no database copy. If a
future admin UI needs to edit charts without a deploy, that is the moment to
revisit this.

This also answers the PRD's open question *"Which 5–10 brands go first?"* —
all 31 already have structured charts, so the non-goal capping it at 10 is
already over-satisfied. The real gap is the opposite one, recorded in
[evals/README.md](../evals/README.md): five brands in the eval set (Daze,
Revice, Maidenform, Auden, Hollister) have **no** chart in the engine, so six of
eighteen cases cannot be scored on reasoning until charts are added.

## 5. Models

Verified against Google's own docs. The 2.5 family is deprecated: as of
2026-12-01 `gemini-2.5-pro` and `gemini-2.5-flash` route automatically to other
models, so neither should be named in new code.

| Job | Model | Why |
| --- | --- | --- |
| Chat, explanation, routing | `gemini-3.8-flash` | Labelled **Stable**. The engine does the maths, so a flash tier is enough. |
| Request parsing (R1) | `gemini-3.5-flash-lite` | Labelled Stable; the PRD asks for a cheaper model here. |
| Embeddings | `gemini-embedding-2` at `output_dimensionality=1536` | Current model; 1536 is a Google-recommended size. |

Three notes that matter later:

- **The 1536 is not arbitrary.** `gemini-embedding-2` defaults to 3072
  dimensions, and pgvector cannot build an HNSW index on a standard `vector`
  column above **2000**. Choosing 1536 keeps a plain HNSW index available and
  avoids a `halfvec(3072)` cast workaround. `gemini-embedding-2` auto-normalizes
  truncated dimensions, so no manual normalization is needed.
- **This choice is sticky.** Embedding spaces are incompatible between
  `gemini-embedding-001` and `gemini-embedding-2`; changing later means
  re-embedding the whole knowledge base.
- **Not using `gemini-4-*` yet.** `gemini-4-carbon` is the strongest reasoning
  model, but the docs do not label the Gemini 4 chat models GA — that status is
  an inference from their absence from the preview list. Since the LLM here only
  chooses among engine-ranked sizes, the reasoning headroom is not worth the
  status risk. Revisit after the first eval run. No `-latest` aliases, per
  Google's own production guidance.

## 6. Resolved decisions

1. **One clarifying question or two?** ~~Goals says two, R5 says one.~~
   **Resolved: two.** R5 and the flow prose in the PRD now match Goals, and the
   state caps `questions_asked` at 2. The clarifying-question *rate* metric
   (≤ 30% of requests) counts requests that triggered any question, not the
   number asked.
2. **Eval path.** ~~The PRD and brief both say `evals/fit_cases.csv`.~~
   **Resolved:** the PRD now points at `evals/cases/private/fit_cases.csv`
   (gitignored at `.gitignore:17`) and names the sample file. CI loads cases
   from a private Supabase table instead, which Phase 4 will do.

3. **How wide a waist does minus. serve?** **Resolved: 30 inches.** Above that
   the agent does not answer. This is a **scope** limit, not a plausibility
   claim and not a judgement: a 34" waist is a real waist, it is simply outside
   the frame this tool has brand data and proportion blocks for, and R6 forbids
   phrasing it any other way.

   `checkWaist` (api/_schema.ts) and `check_waist` (agent/tools/engine.py) split
   an out-of-scope waist three ways, and return a `code` so the agent asks one
   targeted question instead of echoing a raw message:

   | Waist | Reading | Code |
   | --- | --- | --- |
   | 18–30 | inches, in scope | accepted |
   | 46–76 | centimetres (18–30") | `waist_looks_like_cm`, with the conversion |
   | 31–45 | above the inch ceiling, below the cm floor | `waist_unclear` |
   | < 18 or > 76 | out of range either way | `waist_unclear` |

   Note the asymmetry with the browser app: the app calls the engines directly
   and still assesses any body, because its job is to tell anyone where they
   fall against the blocks. Only the agent path is scope-gated.

4. **Numeric cup.** The cup index IS the bust-minus-ribcage span in whole
   inches: A = 1", B = 2", C = 3", D = 4", with AA the half-inch case below A.
   `cupIndex` is serialized so cups can be stepped for the within-one-size
   metric. An unnamed letter yields `null`, never `0`, because `0` is AA.

Your Phase 4 instruction to skip alteration accuracy where `expected_alteration`
is blank matches the schema exactly: blank means *not yet labelled*, `none`
means *nothing needed*, and 15 of 18 rows are now labelled.

## 7. Files to add or change

**Phase 1 — data and engine tools**

| File | Add/change |
| --- | --- |
| `api/engine.ts` | add — Node function wrapping `computeProfile`/`recommendBras`/`recommendBottoms`/`assessPetite` |
| `api/_schema.ts` | add — request/response types shared with the agent contract |
| `src/engine/__tests__/golden.test.ts` | add — pins current engine output on known inputs |
| `vercel.json` | add — route `/api/*`, pin the Node runtime |
| `supabase/migrations/0001_extensions.sql` | add — `create extension vector` |
| `supabase/migrations/0002_knowledge.sql` | add — `knowledge_chunks` + HNSW index |
| `supabase/migrations/0003_users.sql` | add — `user_profiles`, RLS on |
| `supabase/migrations/0004_recommendations.sql` | add — `recommendations`, `fit_feedback`, RLS on |
| `supabase/migrations/0005_eval_cases.sql` | add — private eval-case table for CI |
| `agent/` | add — package root |
| `agent/config.py` | add — settings, model IDs, env validation |
| `agent/tools/engine.py` | add — typed client for `api/engine.ts` |
| `agent/tools/retrieval.py` | add — pgvector search |
| `agent/tests/test_engine_contract.py` | add — same golden cases, across the boundary |
| `scripts/ingest.py` | add — chunk, embed, upsert; re-runnable |
| `data/fit_notes/EXAMPLE.md` | add — the format to follow |
| `.env.example` | add |
| `.gitignore` | change — Python ignores (`__pycache__/`, `.venv/`, `.pytest_cache/`) |

**Phase 2 — agent graph:** `agent/state.py`, `agent/graph.py`,
`agent/nodes/{parse,profile,engine,retrieve,ask,recommend}.py`,
`agent/prompts/{persona,parse,recommend}.py`, `agent/schemas.py`,
`agent/checkpointer.py`, `agent/tests/test_graph.py`.

**Phase 3 — API and UI:** `agent/main.py`, `agent/routes/{chat,feedback}.py`;
`src/components/MissMinusPanel.tsx`, `RecommendationCard.tsx`,
`ClarifyingQuestion.tsx`, `FitFeedback.tsx`, `src/api/missMinus.ts`; changes to
`src/App.tsx`, `src/components/SiteHeader.tsx` (new route), `src/styles.css`.

**Phase 4 — evals and observability:** `evals/run_evals.py`,
`evals/metrics.py`, `evals/load_cases.py`, `.github/workflows/evals.yml`,
`agent/logging.py`; changes to `README.md` and `evals/README.md`.

## 8. Dependencies

Per your ground rule, nothing here gets installed without your OK, and nothing
outside this list gets added without asking.

**Python:** `langgraph`, `langgraph-checkpoint-postgres`, `psycopg[binary,pool]`,
`langchain-google-genai` (chat), `google-genai` (embeddings), `supabase`,
`fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `httpx`,
`structlog`, `pytest`, `pytest-asyncio`.

**Node:** `vitest` (dev only) for the golden engine tests — the repo has no test
runner today.

Two I want to flag rather than bury:

- **Two Google packages, not one.** `langchain-google-genai` gives LangGraph
  clean tool-calling; `google-genai` gives direct control of
  `output_dimensionality`, which section 5 depends on. I have not confirmed the
  LangChain wrapper exposes that parameter — I will check in Phase 1 and collapse
  to one package if it does.
- **`structlog`** is for R10's structured per-node logs. Droppable if you would
  rather use stdlib `logging`.

## 9. Version findings (2026-12-16)

| Package | Finding | Confidence |
| --- | --- | --- |
| `langgraph` | 1.2.22 | GitHub releases |
| `langgraph-checkpoint-postgres` | 3.2.1 (mirrors still show 3.0.5/3.1.2) | GitHub releases; confirm on PyPI before pinning |
| `supabase` (Python) | 2.34.1; a 3.0.0a1 alpha exists — not using a pre-release | mirror, medium |
| `fastapi` | ≥ 0.140.8 (2026-07-28); likely newer | **unresolved** — pin at install |
| pgvector | HNSW caps `vector` at 2000 dims, `halfvec` at 4000 | consistent across sources |
| Vercel Hobby functions | 300 s max duration | official limits page |

Exact pins get recorded in Phase 1 from the resolved install, not from these
figures.
