"""Fit-note retrieval from pgvector (PRD R3).

Retrieval is conditional by design: the PRD says fit notes are fetched only when
the engine cannot pick a clear winner, or when the category has known quirks. The
decision lives in the graph; this module just does the search.

Every chunk returned carries its source, because R3 requires each note used to be
cited and an uncitable note is not usable in an answer.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from langchain_google_genai import GoogleGenerativeAIEmbeddings
from supabase import Client, create_client

from agent.config import EMBED_DIM, EMBED_MODEL, get_settings

#: Categories where the engine's top sizes being close is not the only reason to
#: look for notes — these have known brand-specific quirks (R3).
QUIRKY_CATEGORIES = {"bra"}

#: Below this similarity a chunk is noise and is dropped rather than cited.
MIN_SIMILARITY = 0.35


@dataclass(frozen=True)
class RetrievedNote:
    content: str
    source_label: str
    source_url: str | None
    brand_id: str | None
    category: str | None
    similarity: float

    def citation(self) -> dict[str, Any]:
        """The shape that goes into `recommendations.sources`."""
        return {
            "label": self.source_label,
            "url": self.source_url,
            "similarity": round(self.similarity, 3),
        }


def _embeddings() -> GoogleGenerativeAIEmbeddings:
    settings = get_settings()
    return GoogleGenerativeAIEmbeddings(
        model=EMBED_MODEL,
        google_api_key=settings.google_api_key.get_secret_value(),
        output_dimensionality=EMBED_DIM,
        # gemini-embedding-2 does not accept task_type; the task is expressed in
        # the prompt text instead (see embed_query).
    )


def service_client() -> Client:
    """A Supabase client using the service-role key.

    Bypasses RLS, so it stays server-side. `knowledge_chunks` and `eval_cases`
    have no anon policy at all and are reachable only this way.
    """
    settings = get_settings()
    return create_client(
        settings.supabase_url,
        settings.supabase_service_role_key.get_secret_value(),
    )


def embed_query(text: str) -> list[float]:
    """Embed a search query.

    gemini-embedding-2 takes the task in the text rather than a `task_type`
    parameter, so the prefix below is load-bearing: without it a query is
    embedded as a document and retrieval quality drops.
    """
    return _embeddings().embed_query(f"task: search result | query: {text}")


def embed_documents(texts: list[str]) -> list[list[float]]:
    return _embeddings().embed_documents(texts)


def search_notes(
    query: str,
    *,
    brand_id: str | None = None,
    category: str | None = None,
    limit: int = 6,
    client: Client | None = None,
) -> list[RetrievedNote]:
    """Nearest fit notes, filtered by brand and category before ranking."""
    client = client or service_client()
    response = client.rpc(
        "match_knowledge_chunks",
        {
            "query_embedding": embed_query(query),
            "match_count": limit,
            "filter_brand": brand_id,
            "filter_category": category,
        },
    ).execute()

    notes = [
        RetrievedNote(
            content=row["content"],
            source_label=row["source_label"],
            source_url=row.get("source_url"),
            brand_id=row.get("brand_id"),
            category=row.get("category"),
            similarity=float(row["similarity"]),
        )
        for row in (response.data or [])
    ]
    return [n for n in notes if n.similarity >= MIN_SIMILARITY]


def assert_no_test_leakage(client: Client | None = None) -> None:
    """Fail loudly if a test-split item reached the knowledge base.

    The PRD's no-leakage rule is that test-set items never go into the corpus.
    Phase 4's runner calls this before scoring, so a leak stops the run instead
    of quietly inflating the number.
    """
    client = client or service_client()
    response = (
        client.table("knowledge_chunks")
        .select("id, source_label", count="exact")
        .eq("eval_test_item", True)
        .execute()
    )
    if response.data:
        labels = sorted({row["source_label"] for row in response.data})
        raise RuntimeError(
            f"{len(response.data)} knowledge chunk(s) are flagged as test-split items: {labels}. "
            "Test items must never enter the knowledge base."
        )
