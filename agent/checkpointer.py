"""The LangGraph Postgres checkpointer.

This is what makes R5 possible. A clarifying question suspends the graph
mid-run; the checkpointer writes the whole state to Postgres so the next request
resumes at exactly that point instead of starting over.

Connection mode matters here and nowhere else in the agent. Supabase's
transaction pooler cannot run prepared statements, which psycopg uses by
default, so `Settings.prepare_threshold` returns None for that endpoint and 5
for the other two. Getting this wrong fails at runtime, under load, not at
startup.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

import structlog
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from agent.config import get_settings

log = structlog.get_logger(__name__)

#: Our own Pydantic models that get written into a checkpoint. LangGraph warns
#: when it deserializes a type it was not told about and will refuse outright in
#: a later version, so they are declared rather than left to a fallback.
ALLOWED_MSGPACK_MODULES: tuple[tuple[str, str], ...] = (
    ("agent.schemas", "ParsedRequest"),
    ("agent.schemas", "Recommendation"),
    ("agent.schemas", "Source"),
    ("agent.schemas", "ClarifyingQuestion"),
)


def serde() -> JsonPlusSerializer:
    """The serializer every checkpointer in this project is built with."""
    return JsonPlusSerializer(allowed_msgpack_modules=ALLOWED_MSGPACK_MODULES)


def connection_kwargs() -> dict:
    """psycopg settings the checkpointer needs.

    `autocommit` is required by the saver's own setup, and `row_factory` is what
    LangGraph's queries expect.
    """
    from psycopg.rows import dict_row

    settings = get_settings()
    kwargs: dict = {"autocommit": True, "row_factory": dict_row}
    if settings.prepare_threshold is None:
        # Transaction pooler: prepared statements are unsupported, not merely
        # slow. Leaving this on produces "prepared statement already exists"
        # under concurrency.
        kwargs["prepare_threshold"] = None
    return kwargs


@asynccontextmanager
async def checkpointer_pool() -> AsyncIterator[AsyncPostgresSaver]:
    """A pooled checkpointer for the service's lifetime.

    Pooled rather than per-request: opening a Postgres connection per turn would
    dominate the latency of a graph whose own work is two model calls.
    """
    settings = get_settings()
    url = settings.database_url.get_secret_value()

    async with AsyncConnectionPool(
        conninfo=url,
        max_size=10,
        open=False,
        kwargs=connection_kwargs(),
        # Supabase's pooler closes a connection it has seen sit idle, and the
        # pool has no way to know. Without this the first request after a quiet
        # spell gets a dead socket and fails with "server closed the connection
        # unexpectedly" — which looks like a database outage and is really just
        # a stale handle. `check` pings before handing one out and replaces it
        # if it has gone; `max_idle` retires it first in the ordinary case.
        check=AsyncConnectionPool.check_connection,
        max_idle=120.0,
    ) as pool:
        await pool.open(wait=True)
        saver = AsyncPostgresSaver(pool, serde=serde())  # type: ignore[arg-type]
        log.info("checkpointer.ready", mode=settings.connection_mode)
        yield saver


@asynccontextmanager
async def single_connection_checkpointer() -> AsyncIterator[AsyncPostgresSaver]:
    """One connection, for scripts and tests rather than the service."""
    settings = get_settings()
    async with await AsyncConnection.connect(
        settings.database_url.get_secret_value(), **connection_kwargs()
    ) as conn:
        yield AsyncPostgresSaver(conn, serde=serde())  # type: ignore[arg-type]


async def ensure_tables() -> None:
    """Create LangGraph's checkpoint tables if they are not there.

    Idempotent, and separate from the Supabase migrations on purpose: these
    tables are LangGraph's own, their shape belongs to the library, and a
    migration of ours that pinned it would break on the library's next change.
    """
    async with single_connection_checkpointer() as saver:
        await saver.setup()
    log.info("checkpointer.tables_ready")
