#!/usr/bin/env python
"""Preflight for the Miss Minus agent: does every live dependency actually work?

Phase 1 built the data layer and the engine client, but none of it had ever run
against a real Supabase project or a real API key. This script is the gate
between "the code exists" and "the code is wired": it checks each external
dependency in turn and prints one line per check.

It prints no secret values — only hostnames, counts and dimensions. Run it
after filling in .env, and again any time a key is rotated or a migration added:

    .venv/bin/python scripts/doctor.py

Exit status is 0 only if every check passes, so CI can call it directly.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Callable
from urllib.parse import urlsplit

# Importable as `scripts/doctor.py` from anywhere, like scripts/ingest.py.
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))
# Settings read `.env` relative to the process cwd, so anchor it to the repo.
os.chdir(REPO_ROOT)

# --- result plumbing -------------------------------------------------------

OK, FAIL, SKIP = "ok", "FAIL", "skip"

_results: list[tuple[str, str, str]] = []


def record(status: str, name: str, detail: str) -> None:
    _results.append((status, name, detail))
    mark = {OK: "  ok  ", FAIL: " FAIL ", SKIP: " skip "}[status]
    print(f"[{mark}] {name}: {detail}", flush=True)


def check(name: str, fn: Callable[[], str]) -> bool:
    """Run one check. A raised exception is a failure, not a crash."""
    try:
        record(OK, name, fn())
        return True
    except Exception as exc:  # noqa: BLE001 - a failed check must not stop the rest
        record(FAIL, name, f"{type(exc).__name__}: {exc}")
        return False


def host_of(url: str) -> str:
    """The hostname alone. Used so a Postgres URL never prints its password."""
    return urlsplit(url).hostname or "?"


# --- the checks ------------------------------------------------------------


#: Fragments that only appear in .env.example's placeholders. A value still
#: holding one was never filled in, and reporting that is far more useful than
#: letting eight later checks fail with eight unrelated-looking errors.
PLACEHOLDERS = ("YOUR-PROJECT", "YOUR-REGION", "YOUR-APP", "your-project", "your-region", "your-app")


def check_settings() -> str:
    from agent.config import EMBED_DIM, get_settings

    settings = get_settings()

    unfilled = [
        name
        for name, value in {
            "SUPABASE_URL": settings.supabase_url,
            "DATABASE_URL": settings.database_url.get_secret_value(),
            "ENGINE_BASE_URL": settings.engine_base_url,
            "CORS_ORIGINS": settings.cors_origins,
        }.items()
        if any(token in value for token in PLACEHOLDERS)
    ]
    if unfilled:
        raise AssertionError(
            f"still holding .env.example placeholders: {', '.join(unfilled)}. "
            "Fill these in before the remaining checks mean anything."
        )
    tracing = "on" if settings.tracing_enabled else "off"
    return (
        f"loaded; supabase={host_of(settings.supabase_url)} "
        f"db={host_of(settings.database_url.get_secret_value())} "
        f"({settings.connection_mode} mode) "
        f"engine={host_of(settings.engine_base_url)} dim={EMBED_DIM} tracing={tracing}"
    )


def check_embeddings() -> str:
    """The API key works, and the model returns the dimension the schema expects."""
    from agent.config import EMBED_DIM, EMBED_MODEL
    from agent.tools.retrieval import embed_query

    vector = embed_query("petite low rise jeans 22 waist")
    if len(vector) != EMBED_DIM:
        raise AssertionError(
            f"{EMBED_MODEL} returned {len(vector)} dimensions, but knowledge_chunks.embedding "
            f"is vector({EMBED_DIM}). Every stored vector would be rejected."
        )
    return f"{EMBED_MODEL} returned {len(vector)} dimensions"


#: Every table the agent touches, with the migration that creates it.
TABLES = {
    "knowledge_chunks": "0002",
    "user_profiles": "0003",
    "recommendations": "0004",
    "fit_feedback": "0004",
    "eval_cases": "0005",
}


def check_tables() -> str:
    """All five tables exist and are reachable with the service-role key."""
    from agent.tools.retrieval import service_client

    client = service_client()
    counts, missing = [], []
    for table, migration in TABLES.items():
        try:
            response = client.table(table).select("*", count="exact").limit(0).execute()
            counts.append(f"{table}={response.count}")
        except Exception as exc:  # noqa: BLE001
            missing.append(f"{table} (migration {migration}: {exc})")
    if missing:
        raise AssertionError("unreachable: " + "; ".join(missing))
    return "rows " + ", ".join(counts)


def check_rpc() -> str:
    """match_knowledge_chunks exists and is callable with a real-width vector."""
    from agent.config import EMBED_DIM
    from agent.tools.retrieval import service_client

    response = service_client().rpc(
        "match_knowledge_chunks",
        {
            "query_embedding": [0.0] * EMBED_DIM,
            "match_count": 1,
            "filter_brand": None,
            "filter_category": None,
        },
    ).execute()
    return f"callable, returned {len(response.data or [])} row(s)"


def check_leakage() -> str:
    """The Phase 4 no-leakage rule, asserted now rather than at scoring time."""
    from agent.tools.retrieval import assert_no_test_leakage

    assert_no_test_leakage()
    return "no test-split items in the knowledge base"


def check_postgres() -> str:
    """The direct connection works and pgvector built its HNSW index.

    The REST checks above go through PostgREST; the checkpointer does not, so a
    working REST API does not prove DATABASE_URL is right.
    """
    import psycopg

    from agent.config import get_settings

    url = get_settings().database_url.get_secret_value()
    with psycopg.connect(url, connect_timeout=10) as conn, conn.cursor() as cur:
        cur.execute("select current_setting('server_version')")
        version = cur.fetchone()[0]  # type: ignore[index]

        cur.execute(
            "select e.extversion, n.nspname from pg_extension e "
            "join pg_namespace n on n.oid = e.extnamespace where e.extname = 'vector'"
        )
        row = cur.fetchone()
        if row is None:
            raise AssertionError("the `vector` extension is not installed; run migration 0001")
        vector_version, vector_schema = row

        # Worth printing: pgvector sits in `extensions` on a new Supabase
        # project, and anything that pins a search_path without it loses the
        # `<=>` operator while the `vector` type still resolves.
        cur.execute(
            "select p.proconfig from pg_proc p "
            "where p.proname = 'match_knowledge_chunks' "
            "and p.pronamespace = 'public'::regnamespace"
        )
        fn = cur.fetchone()
        if fn is not None:
            config = " ".join(fn[0] or [])
            if vector_schema not in config and "search_path" in config:
                raise AssertionError(
                    f"match_knowledge_chunks pins `{config}`, which excludes `{vector_schema}` "
                    f"where pgvector lives. The <=> operator will not resolve. Re-run 0002."
                )

        cur.execute(
            "select indexdef from pg_indexes "
            "where schemaname = 'public' and indexname = 'knowledge_chunks_embedding_idx'"
        )
        if cur.fetchone() is None:
            raise AssertionError(
                "knowledge_chunks_embedding_idx is missing; retrieval would fall back to a "
                "sequential scan. Re-run migration 0002"
            )
    return (
        f"postgres {version}, pgvector {vector_version} in `{vector_schema}`, HNSW index present"
    )


def check_rls() -> str:
    """RLS is enabled on every table that holds body measurements.

    The service-role key bypasses RLS, so these checks cannot notice a table
    left open — only a direct catalogue read can.
    """
    import psycopg

    from agent.config import get_settings

    url = get_settings().database_url.get_secret_value()
    with psycopg.connect(url, connect_timeout=10) as conn, conn.cursor() as cur:
        cur.execute(
            "select relname, relrowsecurity from pg_class "
            "where relnamespace = 'public'::regnamespace and relname = any(%s)",
            (list(TABLES),),
        )
        state = dict(cur.fetchall())
    open_tables = sorted(t for t, enabled in state.items() if not enabled)
    if open_tables:
        raise AssertionError(
            f"Row Level Security is OFF on: {', '.join(open_tables)}. "
            "These tables hold body measurements."
        )
    return f"enabled on all {len(state)} tables"


def check_grants() -> str:
    """service_role can actually reach every table.

    RLS says which rows; a GRANT says whether the table is reachable at all.
    Missing the grant fails with 42501 before any policy is consulted, and
    nothing about a correct set of policies hints at it.
    """
    import psycopg

    from agent.config import get_settings

    url = get_settings().database_url.get_secret_value()
    with psycopg.connect(url, connect_timeout=10) as conn, conn.cursor() as cur:
        cur.execute(
            "select c.relname from pg_class c "
            "where c.relnamespace = 'public'::regnamespace and c.relname = any(%s) "
            "and not has_table_privilege('service_role', c.oid, 'select')",
            (list(TABLES),),
        )
        ungranted = sorted(row[0] for row in cur.fetchall())
    if ungranted:
        raise AssertionError(
            f"service_role cannot select from: {', '.join(ungranted)}. "
            "Run migration 0006."
        )
    return f"service_role reaches all {len(TABLES)} tables"


def check_engine() -> str:
    """The TypeScript engine answers over HTTP — the one dependency not on Supabase."""
    import httpx

    from agent.config import get_settings

    settings = get_settings()
    response = httpx.get(settings.engine_url, timeout=settings.engine_timeout_s)
    response.raise_for_status()
    body = response.json()
    if not body.get("ok"):
        raise AssertionError(f"readiness probe did not report ok: {body}")
    return (
        f"GET {settings.engine_url} -> {response.status_code}; "
        f"{body.get('braBrands', '?')} bra / {body.get('bottomBrands', '?')} bottom brands"
    )


#: The standard body_1 measurements. The six required numbers were settled on
#: 2026-12-19; the qualitative fields come from PRESETS['reference-wearer'].
#:
#: All of them are here on purpose. The wearer's verified bras are 32A, and the
#: engine only reaches 32A when `bandFit` and `breastFootprint` are both given:
#: the six numbers alone give 30A, and either qualitative field on its own gives
#: a different wrong answer. So this is a correctness check on the deployed
#: engine, not merely a liveness one.
BODY_1 = {
    "heightIn": 64.5,
    "underbustIn": 28,
    "bustIn": 30,
    "waistIn": 22,
    "hipIn": 30,
    "inseamIn": 31,
    "armscyeIn": 11.5,
    "upperArmIn": 10,
    "breastShape": "shallow",
    "rootWidth": "wide",
    "breastFootprint": "large",
    "bandFit": "relaxed",
    "risePreference": "low",
}
BODY_1_EXPECTED_BRA = "32A"
BODY_1_EXPECTED_BOTTOM = "000"


def check_engine_roundtrip() -> str:
    """A real recommendation, end to end, on the standard body_1 measurements."""
    import asyncio

    from agent.tools.engine import Measurements, call_engine

    result = asyncio.run(call_engine(Measurements(**BODY_1)))
    bra = result.bras.recommended.label if result.bras else "?"
    petite = (result.petite.model_dump() if result.petite else {}).get("isPetiteFrame", "?")

    aero = next(
        (m for m in (result.bottoms.matches if result.bottoms else []) if m.brand.id == "aeropostale"),
        None,
    )
    bottom = aero.size.label if aero else "?"

    if bra != BODY_1_EXPECTED_BRA or not bottom.startswith(BODY_1_EXPECTED_BOTTOM):
        raise AssertionError(
            f"body_1 came back as bra {bra} / Aeropostale {bottom}, but the verified fit "
            f"records say {BODY_1_EXPECTED_BRA} and {BODY_1_EXPECTED_BOTTOM}. The deployed "
            "engine is behind this branch."
        )
    return f"body_1 -> bra {bra}, Aeropostale {bottom}, petite frame={petite}"


CHECKS: list[tuple[str, Callable[[], str]]] = [
    ("settings", check_settings),
    ("gemini embeddings", check_embeddings),
    ("supabase tables", check_tables),
    ("match_knowledge_chunks", check_rpc),
    ("eval leakage", check_leakage),
    ("postgres + pgvector", check_postgres),
    ("row level security", check_rls),
    ("table grants", check_grants),
    ("engine reachable", check_engine),
    ("engine round trip", check_engine_roundtrip),
]


def main() -> int:
    print("Miss Minus preflight\n")

    # Settings gate the rest: without them every later check fails with the same
    # root cause, which buries the one line that matters.
    if not check("settings", check_settings):
        for name, _ in CHECKS[1:]:
            record(SKIP, name, "no settings")
        print("\nFill in .env (copy .env.example) and run this again.")
        return 1

    for name, fn in CHECKS[1:]:
        check(name, fn)

    failed = [name for status, name, _ in _results if status == FAIL]
    print()
    if failed:
        print(f"{len(failed)} of {len(_results)} checks failed: {', '.join(failed)}")
        return 1
    print(f"all {len(_results)} checks passed — the agent's dependencies are live")
    return 0


if __name__ == "__main__":
    sys.exit(main())
