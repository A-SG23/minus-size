"""Who is asking: the shopper's Supabase identity, verified server-side.

A shopper who ticks "Remember my measurements on this device" is signed in
anonymously by Supabase, which issues a real auth.uid() with no email or
password. The browser sends that session's access token as a bearer token, and
this module asks Supabase Auth whether the token is genuine and current before
the agent treats the request as that user's.

The user id is never taken from the request body. Accepting a client-asserted id
would let anyone name another shopper's id and have the agent, which reads with
the service-role key and so bypasses RLS, load that shopper's measurements.

Verification failing is not an error. The request carries on anonymously, which
grants nothing: an anonymous request can only use the measurements it sent.
"""

from __future__ import annotations

import asyncio

import structlog

from agent.tools.retrieval import service_client

log = structlog.get_logger(__name__)

#: A Supabase access token is a JWT of a few hundred bytes to ~1.5 KB. Anything
#: far longer is not one, and is refused before it costs a network call.
MAX_TOKEN_CHARS = 4096


def bearer_token(authorization: str | None) -> str | None:
    """The token from an `Authorization: Bearer …` header, or None."""
    if not authorization:
        return None
    scheme, _, token = authorization.strip().partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token or len(token) > MAX_TOKEN_CHARS:
        return None
    return token


def _lookup(token: str) -> str | None:
    """Ask Supabase Auth who the token belongs to. Blocking; run in a thread."""
    response = service_client().auth.get_user(token)
    user = getattr(response, "user", None)
    user_id = getattr(user, "id", None)
    return str(user_id) if user_id else None


async def verified_user_id(authorization: str | None) -> str | None:
    """The verified Supabase user id behind this request, or None for anonymous.

    Asks Supabase Auth rather than checking the signature locally, so a session
    that was signed out or deleted stops working at once instead of at expiry.
    One round trip per request that carries a token, which only opted-in
    shoppers send.
    """
    token = bearer_token(authorization)
    if token is None:
        return None
    try:
        user_id = await asyncio.to_thread(_lookup, token)
    except Exception as exc:  # noqa: BLE001 — any failure means "not verified"
        log.warning("auth.unverified", error=type(exc).__name__)
        return None
    if user_id is None:
        log.warning("auth.unverified", error="no user")
    return user_id
