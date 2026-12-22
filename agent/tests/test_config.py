"""Settings that would be expensive to get wrong at deploy time.

The connection-mode tests exist because Supabase's three Postgres endpoints are
not interchangeable, and two of them share a hostname. A checkpointer pointed at
transaction mode with prepared statements on fails at runtime, not at startup.
"""

from __future__ import annotations

import pytest

from agent.config import Settings

BASE = {
    "GOOGLE_API_KEY": "test-key",
    "SUPABASE_URL": "https://abcdefgh.supabase.co",
    "SUPABASE_SERVICE_ROLE_KEY": "test-service-role",
    "ENGINE_BASE_URL": "https://minus-size.vercel.app",
}

DIRECT = "postgresql://postgres:pw@db.abcdefgh.supabase.co:5432/postgres"
SESSION = "postgresql://postgres.abcdefgh:pw@aws-0-us-west-1.pooler.supabase.com:5432/postgres"
TRANSACTION = "postgresql://postgres.abcdefgh:pw@aws-0-us-west-1.pooler.supabase.com:6543/postgres"


def make(**overrides: str) -> Settings:
    return Settings(**{**BASE, "DATABASE_URL": DIRECT, **overrides})  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("url", "expected"),
    [(DIRECT, "direct"), (SESSION, "session"), (TRANSACTION, "transaction")],
)
def test_connection_mode_distinguishes_all_three_endpoints(url: str, expected: str) -> None:
    assert make(DATABASE_URL=url).connection_mode == expected


def test_session_and_transaction_differ_only_by_port() -> None:
    """The guard against detecting the pooler by hostname alone."""
    assert SESSION.replace(":5432", ":6543") == TRANSACTION
    assert make(DATABASE_URL=SESSION).connection_mode != make(
        DATABASE_URL=TRANSACTION
    ).connection_mode


def test_only_transaction_mode_disables_prepared_statements() -> None:
    assert make(DATABASE_URL=TRANSACTION).prepare_threshold is None
    assert make(DATABASE_URL=SESSION).prepare_threshold is not None
    assert make(DATABASE_URL=DIRECT).prepare_threshold is not None


def test_secrets_do_not_print() -> None:
    """A traceback or log line must not leak the service-role key."""
    settings = make()
    for rendering in (str(settings), repr(settings)):
        assert "test-service-role" not in rendering
        assert "pw@" not in rendering


def test_wildcard_cors_is_rejected() -> None:
    with pytest.raises(ValueError, match="body measurements"):
        make(CORS_ORIGINS="*")


def test_trailing_slashes_are_stripped_so_urls_do_not_double_up() -> None:
    settings = make(ENGINE_BASE_URL="https://minus-size.vercel.app/")
    assert settings.engine_url == "https://minus-size.vercel.app/api/engine"


def test_blank_optional_secrets_count_as_unset() -> None:
    """.env.example ships `LANGSMITH_API_KEY=` empty.

    An empty string is not None, so without the coercion the agent reports
    tracing as on and tries to trace with no credential.
    """
    settings = make(LANGSMITH_API_KEY="", SUPABASE_ANON_KEY="   ")
    assert settings.tracing_enabled is False
    assert settings.supabase_anon_key is None


def test_a_real_langsmith_key_still_enables_tracing() -> None:
    assert make(LANGSMITH_API_KEY="lsv2_pt_real").tracing_enabled is True
