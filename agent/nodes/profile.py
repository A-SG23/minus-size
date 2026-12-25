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

#: `user_profiles` column -> engine field. The browser writes the same row
#: through the same mapping (src/api/profileStore.ts); keep the two in step.
PROFILE_COLUMNS: dict[str, str] = {
    "height_in": "heightIn",
    "underbust_in": "underbustIn",
    "bust_in": "bustIn",
    "waist_in": "waistIn",
    "hip_in": "hipIn",
    "inseam_in": "inseamIn",
    "waist_to_floor_in": "waistToFloorIn",
    "breast_shape": "breastShape",
    "root_width": "rootWidth",
    "breast_footprint": "breastFootprint",
    "band_fit": "bandFit",
    "rise_preference": "risePreference",
    "armscye_in": "armscyeIn",
    "upper_arm_in": "upperArmIn",
}

_NUMERIC_COLUMNS = {c for c in PROFILE_COLUMNS if c.endswith("_in")}


def measurements_from_row(row: dict) -> dict:
    """A `user_profiles` row as the engine's measurements, unset fields dropped.

    Postgres `numeric` can arrive as a string from some clients, so inch columns
    are coerced to float rather than trusted to be numbers already.
    """
    out: dict = {}
    for column, field in PROFILE_COLUMNS.items():
        value = row.get(column)
        if value is None:
            continue
        out[field] = float(value) if column in _NUMERIC_COLUMNS else value
    return out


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

    # The table has one column per measurement, not a single JSON column; an
    # earlier version selected "measurements" and would have failed here.
    response = (
        service_client()
        .table("user_profiles")
        .select(",".join(PROFILE_COLUMNS))
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    rows = response.data or []
    measurements = measurements_from_row(rows[0]) if rows else {}
    if not has_required_measurements(measurements):
        log.info("profile.none_saved", user_id=user_id)
        return {"measurements_from_profile": False}

    log.info("profile.loaded", fields=sorted(measurements.keys()))
    return {"measurements": measurements, "measurements_from_profile": True}
