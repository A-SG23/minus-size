"""R1: the parse node.

Turns the shopper's message into a `ParsedRequest`. Runs on the cheap model
because this is extraction, not judgement, and uses structured output so a
malformed field fails here rather than three nodes later.
"""

from __future__ import annotations

import structlog
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from agent.config import PARSE_MODEL, get_settings
from agent.prompts.parse import BRAND_LIST_HEADER, PARSE_SYSTEM
from agent.schemas import ParsedRequest
from agent.state import AgentState
from agent.tools.engine import Brand, BrandCatalogue, fetch_brands

log = structlog.get_logger(__name__)


def _model() -> ChatGoogleGenerativeAI:
    settings = get_settings()
    return ChatGoogleGenerativeAI(
        model=PARSE_MODEL,
        google_api_key=settings.google_api_key.get_secret_value(),
        # Extraction should be repeatable: the same message should parse the same
        # way on a retry, and in the eval runner.
        temperature=0,
    )


def _last_user_text(state: AgentState) -> str:
    for message in reversed(state.get("messages") or []):
        if getattr(message, "type", None) == "human":
            return str(message.content)
        if isinstance(message, dict) and message.get("role") == "user":
            return str(message.get("content", ""))
    return ""


def _brand_line(brand: Brand) -> str:
    line = f"- {brand.id} ({brand.name})"
    if brand.styles:
        line += " — styles: " + " | ".join(brand.styles)
    return line


async def parse_node(state: AgentState) -> dict:
    """Extract brand, item, category, fabric and fit intent."""
    text = _last_user_text(state)
    if not text.strip():
        return {"request": ParsedRequest()}

    catalogue: BrandCatalogue = await fetch_brands()
    brand_lines = "\n".join(_brand_line(b) for b in [*catalogue.bras, *catalogue.bottoms])

    structured = _model().with_structured_output(ParsedRequest)
    request: ParsedRequest = await structured.ainvoke(
        [
            SystemMessage(content=f"{PARSE_SYSTEM}\n\n{BRAND_LIST_HEADER}\n{brand_lines}"),
            HumanMessage(content=text),
        ]
    )

    # Trust but verify: the model is told to use an exact id, so anything not in
    # the catalogue is dropped rather than passed to the engine, which would
    # 404 on it. A brand named but unmatched is the `unknown_brand` case, which
    # the agent reports instead of guessing.
    if request.brand_id and request.brand_id not in catalogue.ids():
        resolved = catalogue.resolve(request.brand_id)
        log.info("parse.brand_id_rejected", given=request.brand_id, resolved=resolved)
        request = request.model_copy(
            update={
                "brand_id": resolved,
                "unknown_brand": resolved is None,
            }
        )
    elif request.brand_id is None and request.brand_name:
        # The model declined to map it; try the exact-match resolver before
        # declaring the brand unknown.
        resolved = catalogue.resolve(request.brand_name)
        if resolved:
            request = request.model_copy(update={"brand_id": resolved, "unknown_brand": False})

    # The same rule for a style, against the brand as now resolved: an exact
    # name of that brand's or nothing. A style the engine does not know would be
    # refused by it; a near miss would answer about the wrong jean.
    styles = catalogue.styles_for(request.brand_id)
    if request.style_name not in styles:
        resolved_style = catalogue.resolve_style(
            request.brand_id, request.style_name
        ) or catalogue.resolve_style(request.brand_id, request.requested_style)
        if request.style_name:
            log.info("parse.style_rejected", given=request.style_name, resolved=resolved_style)
        request = request.model_copy(update={"style_name": resolved_style})

    log.info(
        "parse.done",
        brand_id=request.brand_id,
        category=request.category,
        unknown_brand=request.unknown_brand,
        style_name=request.style_name,
    )
    return {"request": request}
