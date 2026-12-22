"""R8: the profile node.

Loads saved measurements so a returning shopper never re-enters them (user
story 6). Reads with the service-role key because this runs server-side and the
row is keyed to a user id the client does not get to assert.

A missing profile is not an error. The graph continues and either asks or says
what it is assuming.
"""

from __future__ import annotations

import structlog

from agent.state import AgentState
from agent.tools.retrieval import service_client

log = structlog.get_logger(__name__)

#: The six the engine requires. Anything else is an optional refinement.
REQUIRED_FIELDS = ("heightIn", "underbustIn", "bustIn", "waistIn", "hipIn", "inseamIn")


def has_required_measurements(measurements: dict | None) -> bool:
    if not measurements:
        return False
    return all(measurements.get(f) is not None for f in REQUIRED_FIELDS)


async def profile_node(state: AgentState) -> dict:
    """Fill `measurements` from storage when this turn did not supply them."""
    # Measurements passed in with the request win: they are this turn's truth,
    # and the shopper may be asking about a body that has changed.
    if has_required_measurements(state.get("measurements")):
        return {"measurements_from_profile": False}

    user_id = state.get("user_id")
    if not user_id:
        log.info("profile.anonymous")
        return {"measurements_from_profile": False}

    response = (
        service_client()
        .table("user_profiles")
        .select("measurements")
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    rows = response.data or []
    if not rows or not rows[0].get("measurements"):
        log.info("profile.none_saved", user_id=user_id)
        return {"measurements_from_profile": False}

    measurements = rows[0]["measurements"]
    log.info("profile.loaded", fields=sorted(measurements.keys()))
    return {"measurements": measurements, "measurements_from_profile": True}
