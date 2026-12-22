#!/usr/bin/env python
"""Chunk, embed and upsert the fit notes in ``data/fit_notes/*.md``.

Safe to re-run. Each chunk is keyed by a hash of its source, position and text,
so an unchanged note costs nothing and a changed one updates in place instead of
accumulating duplicates. Notes deleted from disk are removed from the corpus
unless ``--keep-orphans`` is passed.

The corpus holds only prose that an answer may cite. It holds no size-chart
numbers: those stay in ``src/data/*.ts``, which the engine reads, so there is
exactly one source of truth for any figure the maths uses.

Usage::

    python scripts/ingest.py                 # ingest everything
    python scripts/ingest.py --dry-run       # parse and chunk, embed nothing
    python scripts/ingest.py --only pacsun   # one brand
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from dataclasses import dataclass
from pathlib import Path

# Allow `python scripts/ingest.py` from the repo root without installing.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from agent.config import EMBED_DIM, EMBED_MODEL  # noqa: E402
from agent.tools.retrieval import embed_documents, service_client  # noqa: E402

NOTES_DIR = Path(__file__).resolve().parent.parent / "data" / "fit_notes"

VALID_CATEGORIES = {"pants", "bra", "shirt", "general"}
VALID_KINDS = {"fit_note", "review", "brand_doc", "measured_garment"}

#: Chunks are whole paragraphs, merged up to this size. A fit note's useful unit
#: is the observation, and splitting mid-observation produces chunks that
#: retrieve well and read as nonsense when cited.
TARGET_CHARS = 900
#: Below this a paragraph is merged forward rather than stored alone.
MIN_CHARS = 120

#: Embedding API calls are batched at this size.
BATCH = 32


@dataclass(frozen=True)
class Chunk:
    source_label: str
    source_url: str | None
    source_kind: str
    brand_id: str | None
    category: str | None
    content: str
    chunk_index: int
    eval_test_item: bool

    @property
    def content_hash(self) -> str:
        digest = hashlib.sha256()
        digest.update(self.source_label.encode())
        digest.update(str(self.chunk_index).encode())
        digest.update(self.content.encode())
        return digest.hexdigest()

    def row(self, embedding: list[float] | None) -> dict:
        return {
            "source_label": self.source_label,
            "source_url": self.source_url,
            "source_kind": self.source_kind,
            "brand_id": self.brand_id,
            "category": self.category,
            "content": self.content,
            "embedding": embedding,
            "content_hash": self.content_hash,
            "eval_test_item": self.eval_test_item,
        }


class FrontMatterError(ValueError):
    """A note's header is missing or malformed. Fail loudly: an uncitable note
    cannot be used in an answer, so a silent skip would quietly shrink the
    corpus."""


def parse_front_matter(text: str, path: Path) -> tuple[dict[str, str], str]:
    if not text.startswith("---"):
        raise FrontMatterError(f"{path.name}: must start with a '---' front-matter block")
    parts = text.split("---", 2)
    if len(parts) < 3:
        raise FrontMatterError(f"{path.name}: front matter is not closed with '---'")

    meta: dict[str, str] = {}
    for line in parts[1].strip().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if ":" not in line:
            raise FrontMatterError(f"{path.name}: front-matter line is not 'key: value': {line!r}")
        key, _, value = line.partition(":")
        meta[key.strip()] = value.strip()

    for required in ("source_label", "source_kind", "category"):
        if not meta.get(required):
            raise FrontMatterError(f"{path.name}: front matter needs a '{required}'")
    if meta["source_kind"] not in VALID_KINDS:
        raise FrontMatterError(f"{path.name}: source_kind must be one of {sorted(VALID_KINDS)}")
    if meta["category"] not in VALID_CATEGORIES:
        raise FrontMatterError(f"{path.name}: category must be one of {sorted(VALID_CATEGORIES)}")

    return meta, parts[2].strip()


def chunk_body(body: str) -> list[str]:
    """Merge paragraphs up to TARGET_CHARS, never splitting one."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
    chunks: list[str] = []
    buffer = ""
    for para in paragraphs:
        candidate = f"{buffer}\n\n{para}".strip() if buffer else para
        if len(candidate) <= TARGET_CHARS or not buffer:
            buffer = candidate
        else:
            chunks.append(buffer)
            buffer = para
    if buffer:
        # A short tail joins the previous chunk rather than standing alone.
        if chunks and len(buffer) < MIN_CHARS:
            chunks[-1] = f"{chunks[-1]}\n\n{buffer}"
        else:
            chunks.append(buffer)
    return chunks


def load_chunks(only: str | None = None) -> list[Chunk]:
    if not NOTES_DIR.exists():
        raise SystemExit(f"no notes directory at {NOTES_DIR}")

    chunks: list[Chunk] = []
    for path in sorted(NOTES_DIR.glob("*.md")):
        # README.md documents the format; it is not a note.
        if path.name.upper() == "README.MD":
            continue
        meta, body = parse_front_matter(path.read_text(encoding="utf-8"), path)
        brand_id = meta.get("brand_id") or None
        if only and brand_id != only:
            continue
        eval_test_item = meta.get("eval_test_item", "false").lower() == "true"
        if eval_test_item:
            # The no-leakage rule: a test-split item must never be retrievable.
            raise SystemExit(
                f"{path.name} is marked eval_test_item: true. Test-split items must not "
                "enter the knowledge base. Remove the file or clear the flag."
            )
        for index, content in enumerate(chunk_body(body)):
            chunks.append(
                Chunk(
                    source_label=meta["source_label"],
                    source_url=meta.get("source_url") or None,
                    source_kind=meta["source_kind"],
                    brand_id=brand_id,
                    category=meta["category"],
                    content=content,
                    chunk_index=index,
                    eval_test_item=False,
                )
            )
    return chunks


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="chunk but do not embed or write")
    parser.add_argument("--only", help="limit to one brand_id")
    parser.add_argument(
        "--keep-orphans",
        action="store_true",
        help="do not delete chunks whose note is gone from disk",
    )
    args = parser.parse_args()

    chunks = load_chunks(args.only)
    if not chunks:
        print("no chunks found")
        return 0

    sources = sorted({c.source_label for c in chunks})
    print(f"{len(chunks)} chunk(s) from {len(sources)} note(s)")
    for label in sources:
        n = sum(1 for c in chunks if c.source_label == label)
        print(f"  {n:3d}  {label}")

    if args.dry_run:
        longest = max(chunks, key=lambda c: len(c.content))
        print(f"\ndry run: nothing embedded. Longest chunk {len(longest.content)} chars.")
        return 0

    client = service_client()

    # Only embed what is new or changed. Embedding is the slow, paid step.
    hashes = [c.content_hash for c in chunks]
    existing: set[str] = set()
    for i in range(0, len(hashes), 200):
        batch = hashes[i : i + 200]
        got = client.table("knowledge_chunks").select("content_hash").in_("content_hash", batch).execute()
        existing.update(row["content_hash"] for row in (got.data or []))

    fresh = [c for c in chunks if c.content_hash not in existing]
    print(f"\n{len(existing)} already current, {len(fresh)} to embed")

    for i in range(0, len(fresh), BATCH):
        batch = fresh[i : i + BATCH]
        vectors = embed_documents([c.content for c in batch])
        for vector in vectors:
            if len(vector) != EMBED_DIM:
                raise SystemExit(
                    f"{EMBED_MODEL} returned {len(vector)} dimensions, expected {EMBED_DIM}. "
                    "The knowledge_chunks column and its HNSW index are built for "
                    f"{EMBED_DIM}; re-check output_dimensionality before ingesting."
                )
        client.table("knowledge_chunks").upsert(
            [c.row(v) for c, v in zip(batch, vectors)],
            on_conflict="content_hash",
        ).execute()
        print(f"  embedded {min(i + BATCH, len(fresh))}/{len(fresh)}")

    if not args.keep_orphans and not args.only:
        live = set(hashes)
        stored = client.table("knowledge_chunks").select("id, content_hash").execute()
        orphans = [row["id"] for row in (stored.data or []) if row["content_hash"] not in live]
        if orphans:
            for i in range(0, len(orphans), 100):
                client.table("knowledge_chunks").delete().in_("id", orphans[i : i + 100]).execute()
            print(f"removed {len(orphans)} orphaned chunk(s)")

    print("done")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
