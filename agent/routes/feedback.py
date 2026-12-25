"""POST /feedback — "did it fit?" (R9).

The only endpoint whose data is ground truth. Everything else in the system
predicts; this observes, and a wrong prediction recorded honestly here is worth
more than a right one nobody confirmed.
"""

from __future__ import annotations

from typing import Literal

import structlog
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from agent.auth import verified_user_id
from agent.persistence import save_feedback

log = structlog.get_logger(__name__)
router = APIRouter()

Outcome = Literal["too_small", "fit", "too_big"]


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recommendation_id: str = Field(..., min_length=1)
    outcome: Outcome
    note: str | None = Field(None, max_length=1000)


class FeedbackResponse(BaseModel):
    saved: bool


@router.post("/feedback", response_model=FeedbackResponse)
async def feedback(body: FeedbackRequest, authorization: str | None = Header(None)) -> FeedbackResponse:
    # Verified from the bearer token, never read from the body (see agent/auth.py).
    user_id = await verified_user_id(authorization)
    saved = save_feedback(
        recommendation_id=body.recommendation_id,
        outcome=body.outcome,
        note=body.note,
        user_id=user_id,
    )
    if not saved:
        # A 502 rather than a 200-with-false: the client should be able to offer
        # a retry, and silently losing a real fit outcome is the one data loss
        # that actually costs us something.
        raise HTTPException(502, "could not record the feedback; please retry")
    return FeedbackResponse(saved=True)
