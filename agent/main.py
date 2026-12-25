"""The Miss Minus service.

FastAPI, with the graph compiled once at startup against a pooled Postgres
checkpointer. Compiling per request would reopen a connection pool on every
turn, which would dominate the latency of a graph whose own work is one model
call.

CORS is explicit and never a wildcard: these endpoints carry body measurements.
The service-role key stays here and never reaches the browser (R7).
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import structlog
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from agent.checkpointer import checkpointer_pool, ensure_tables
from agent.config import get_settings
from agent.graph import compile_graph
from agent.ratelimit import SlidingWindow
from agent.routes import chat as chat_routes
from agent.routes import feedback as feedback_routes

log = structlog.get_logger(__name__)

#: Set at startup. The routes read it through get_graph() so an unstarted app
#: fails with a clear message rather than an AttributeError.
_graph: Any = None


def get_graph() -> Any:
    if _graph is None:
        raise RuntimeError("the graph is not compiled; the app did not start cleanly")
    return _graph


def configure_logging(level: str) -> None:
    """structlog to stdout, with the level from the environment (R10)."""
    logging.basicConfig(format="%(message)s", level=getattr(logging, level.upper(), logging.INFO))
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(
            getattr(logging, level.upper(), logging.INFO)
        ),
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    global _graph
    settings = get_settings()
    configure_logging(settings.log_level)

    # LangGraph's own checkpoint tables, created if absent. Idempotent, and kept
    # out of the Supabase migrations because their shape belongs to the library.
    await ensure_tables()

    async with checkpointer_pool() as checkpointer:
        _graph = await compile_graph(checkpointer)
        log.info(
            "service.ready",
            chat_model=settings.chat_model,
            connection_mode=settings.connection_mode,
            tracing=settings.tracing_enabled,
            origins=settings.cors_origin_list,
        )
        yield
        _graph = None
    log.info("service.stopped")


app = FastAPI(
    title="Miss Minus",
    description="Fit advice for petite frames, grounded in the minus. sizing engine.",
    version="0.3.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def catch_unhandled(request: Request, call_next: Any) -> Response:
    """Turn an unhandled exception into a response, inside the CORS layer.

    Starlette generates its own 500 above all user middleware, so a crash
    produces a response with no Access-Control-Allow-Origin header. The browser
    then refuses to read it and `fetch` rejects with a bare network error —
    which the client cannot tell apart from the service being down. That cost a
    real debugging detour: a dead pooled connection presented in the UI as
    "could not reach the service", while the service was up and logging the
    traceback.

    Returning the 500 from here keeps it inside CORSMiddleware, so the browser
    can read the status and say what actually happened.
    """
    try:
        return await call_next(request)
    except Exception:
        log.exception("request.unhandled", path=request.url.path)
        return JSONResponse({"detail": "the service hit an unexpected error"}, status_code=500)


#: Shared by every caller; see agent/ratelimit.py for why it is not per client.
_limiter = SlidingWindow(get_settings().rate_limit_per_hour, 3600)

#: The calls that spend the Google key or write a row. /health stays free, so
#: the host's health check and the panel's wake-up call never count.
LIMITED_PATHS = frozenset({"/chat", "/feedback"})


@app.middleware("http")
async def cap_requests(request: Request, call_next: Any) -> Response:
    """429 once the hour's budget is spent. Inside CORS, so the browser can
    read the status and the panel can say why rather than "offline"."""
    if request.method == "POST" and request.url.path in LIMITED_PATHS and not _limiter.allow():
        log.warning("request.rate_limited", path=request.url.path)
        return JSONResponse(
            {
                "detail": "Miss Minus has answered a lot of questions in the last hour. "
                "Try again in a few minutes."
            },
            status_code=429,
            headers={"Retry-After": str(_limiter.retry_after_s())},
        )
    return await call_next(request)


# Added last, so it is the outermost layer and every response — the 500 above
# included — leaves with its headers.
app.add_middleware(
    CORSMiddleware,
    # Never "*": a wildcard here would let any page read a body-measurement
    # response. Settings rejects one outright.
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    # authorization carries an opted-in shopper's Supabase access token.
    allow_headers=["content-type", "authorization"],
)

app.include_router(chat_routes.router, tags=["chat"])
app.include_router(feedback_routes.router, tags=["feedback"])


@app.get("/health")
async def health() -> dict:
    """Liveness for the host. Deliberately says nothing about the database:
    a health check that opens a Postgres connection becomes the thing that
    exhausts the pool."""
    settings = get_settings()
    return {
        "ok": True,
        "graph": _graph is not None,
        "chat_model": settings.chat_model,
        "engine": settings.engine_base_url,
    }
