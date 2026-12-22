#!/usr/bin/env python
"""One real request through the graph, end to end.

The unit tests pin the routing and the guards without calling anything. This
calls Gemini and the engine for real, which is the only way to find out whether
the prompts produce a parse the engine accepts and an answer the schema allows.

    .venv/bin/python scripts/smoke_graph.py
    .venv/bin/python scripts/smoke_graph.py "do Aeropostale baggy jeans fit me?"

Needs the engine running (`npm run engine:dev`) and a filled-in .env. Costs two
to four model calls.

It uses an in-memory checkpointer, not Postgres, so nothing is written to the
database and the run is repeatable. A clarifying question is answered with the
canned reply below and the graph resumes, which is the only way to exercise the
interrupt path from a script.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))
os.chdir(REPO_ROOT)

DEFAULT_REQUEST = "Will Aeropostale super low-rise jeans fit me in my usual size?"

#: What to answer a clarifying question with, so the script can get past it.
CANNED_ANSWERS = {
    "bandFit": "relaxed",
    "breastFootprint": "large",
    "fabric_stretch": "some",
    "fit_intent": "fitted",
}

#: body_1, the reference wearer, with the qualitative fields included — the pair
#: `bandFit` and `breastFootprint` have to travel together or the bra answer is
#: wrong in a different direction (see the golden tests).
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


async def main() -> int:
    from langchain_core.messages import HumanMessage

    from agent.graph import compile_graph
    from agent.state import new_state

    text = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_REQUEST
    print(f"> {text}\n")

    from langgraph.checkpoint.memory import InMemorySaver
    from langgraph.types import Command

    from agent.checkpointer import serde

    # The same serializer the Postgres checkpointer uses, so this script
    # exercises the real round-trip rather than an easier one.
    graph = await compile_graph(InMemorySaver(serde=serde()))
    config = {"configurable": {"thread_id": "smoke-1"}}

    state = new_state("smoke-1")
    state["messages"] = [HumanMessage(content=text)]
    state["measurements"] = BODY_1

    final = await graph.ainvoke(state, config)

    # Resume through any clarifying questions, up to the cap, answering each
    # with something a shopper plausibly would.
    for _ in range(3):
        interrupts = final.get("__interrupt__") or []
        if not interrupts:
            break
        payload = interrupts[0].value
        print(f"\n  ? {payload.get('question')}")
        print(f"    ({payload.get('why')})")
        reply = {field: CANNED_ANSWERS.get(field) for field in payload.get("fields", [])}
        reply = {k: v for k, v in reply.items() if v is not None}
        print(f"    -> answering {reply}\n")
        final = await graph.ainvoke(Command(resume=reply), config)

    request = final.get("request")
    print("parsed      :", request.model_dump(exclude_none=True) if request else None)
    print("ranked      :", final.get("ranked_sizes", [])[:6])
    print("close call  :", final.get("is_close_call"))
    print("retrieved   :", final.get("retrieval_reason"), f"({len(final.get('notes', []))} notes)")
    print("hemIn       :", final.get("hem_in"))
    print("questions   :", final.get("questions_asked"))
    if final.get("engine_error"):
        print("engine error:", final["engine_error"])

    recommendation = final.get("recommendation")
    print()
    if recommendation is None:
        print("no recommendation — the agent explained a gap instead:")
        for message in final.get("messages", [])[-1:]:
            print(" ", getattr(message, "content", message))
        return 0

    print(json.dumps(recommendation.model_dump(exclude_none=True), indent=2))

    # The one invariant worth asserting here: the model may not introduce a size.
    ranked = final.get("ranked_sizes") or []
    if recommendation.size not in ranked:
        print(f"\nFAIL: {recommendation.size!r} is not in the engine's ranking {ranked}")
        return 1
    print(f"\nok: {recommendation.size!r} is one of the engine's ranked sizes")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
