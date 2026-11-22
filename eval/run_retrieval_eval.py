#!/usr/bin/env python3
"""Run hybrid retrieval eval: hit@k and MRR over questions.jsonl.

Usage (from repo root):
  apps/worker/.venv/Scripts/python eval/run_retrieval_eval.py
  apps/worker/.venv/Scripts/python eval/run_retrieval_eval.py --k 5 --user-email you@example.com
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKER = ROOT / "apps" / "worker"
QUESTIONS_PATH = Path(__file__).resolve().parent / "questions.jsonl"

sys.path.insert(0, str(WORKER))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(WORKER / ".env")

from app.config import get_settings  # noqa: E402
from app.db import connect  # noqa: E402
from app.embeddings import VoyageEmbeddingClient  # noqa: E402


@dataclass
class Question:
    id: str
    question: str
    expected_answer_summary: str
    expected_document: str
    expected_pages: list[int]


@dataclass
class Hit:
    rank: int
    filename: str
    page_start: int
    page_end: int
    score: float
    content: str

    @property
    def preview(self) -> str:
        return self.content[:100]


def load_questions(path: Path) -> list[Question]:
    items: list[Question] = []
    with path.open(encoding="utf-8") as f:
        for line_no, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            raw = json.loads(line)
            items.append(
                Question(
                    id=str(raw.get("id") or f"q{line_no}"),
                    question=raw["question"],
                    expected_answer_summary=raw.get("expected_answer_summary", ""),
                    expected_document=raw["expected_document"],
                    expected_pages=[int(p) for p in raw["expected_pages"]],
                )
            )
    return items


def to_vector(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.8f}" for v in values) + "]"


def page_hit(hit: Hit, expected_pages: list[int]) -> bool:
    return any(hit.page_start <= page <= hit.page_end for page in expected_pages)


def resolve_user_id(conn, email: str | None) -> str:
    with conn.cursor() as cur:
        if email:
            cur.execute(
                """
                select id::text
                from auth.users
                where email = %s
                limit 1
                """,
                (email,),
            )
            row = cur.fetchone()
            if not row:
                raise SystemExit(f"No auth.users row for email={email}")
            return row["id"]

        cur.execute(
            """
            select user_id::text
            from public.documents
            where status = 'ready'
            order by created_at desc
            limit 1
            """
        )
        row = cur.fetchone()
        if not row:
            raise SystemExit("No ready documents found; ingest PDFs first.")
        return row["user_id"]


def retrieve(
    conn,
    *,
    user_id: str,
    embedding: list[float],
    query: str,
    k: int,
) -> list[Hit]:
    with conn.cursor() as cur:
        cur.execute(
            """
            select filename, page_start, page_end, rrf_score::float8 as score, content
            from public.match_chunks(
              %s::extensions.vector,
              %s,
              %s::uuid,
              null,
              %s,
              greatest(%s * 3, 30),
              60
            )
            """,
            (to_vector(embedding), query, user_id, k, k),
        )
        rows = cur.fetchall()
    return [
        Hit(
            rank=i,
            filename=row["filename"],
            page_start=row["page_start"],
            page_end=row["page_end"],
            score=float(row["score"]),
            content=row["content"],
        )
        for i, row in enumerate(rows, start=1)
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description="Retrieval hit@k / MRR evaluation")
    parser.add_argument("--questions", type=Path, default=QUESTIONS_PATH)
    parser.add_argument("--k", type=int, default=5)
    parser.add_argument("--user-email", type=str, default=None)
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Optional markdown report path (also always prints to stdout)",
    )
    parser.add_argument(
        "--sleep",
        type=float,
        default=21.0,
        help="Seconds to wait between Voyage embed calls (free tier ~3 RPM)",
    )
    args = parser.parse_args()

    questions = load_questions(args.questions)
    if not questions:
        raise SystemExit(f"No questions in {args.questions}")

    get_settings.cache_clear()
    settings = get_settings()
    embedder = VoyageEmbeddingClient(settings)

    hits_at_k = 0
    reciprocal_ranks: list[float] = []
    rows_md: list[str] = []

    with connect(settings) as conn:
        user_id = resolve_user_id(conn, args.user_email)
        print(f"Evaluating {len(questions)} questions for user_id={user_id} @k={args.k}\n")

        for index, q in enumerate(questions):
            if index > 0 and args.sleep > 0:
                time.sleep(args.sleep)
            embedding = embedder.embed_query(q.question)
            hits = retrieve(
                conn,
                user_id=user_id,
                embedding=embedding,
                query=q.question,
                k=args.k,
            )

            first_rank: int | None = None
            matched = False
            for hit in hits:
                if hit.filename == q.expected_document and page_hit(hit, q.expected_pages):
                    matched = True
                    first_rank = hit.rank
                    break

            if matched and first_rank is not None:
                hits_at_k += 1
                reciprocal_ranks.append(1.0 / first_rank)
                status = f"HIT@{first_rank}"
            else:
                reciprocal_ranks.append(0.0)
                status = "MISS"

            top = hits[0] if hits else None
            top_desc = (
                f"{top.filename} p{top.page_start} score={top.score:.4f}"
                if top
                else "(no hits)"
            )
            print(f"[{q.id}] {status}  {q.question}")
            print(f"  expected: {q.expected_document} pages={q.expected_pages}")
            print(f"  top1: {top_desc}")
            rows_md.append(
                f"| {q.id} | {status} | {q.expected_document} | {q.expected_pages} | {top_desc} |"
            )

    n = len(questions)
    hit_rate = hits_at_k / n
    mrr = sum(reciprocal_ranks) / n

    report = "\n".join(
        [
            "# Retrieval evaluation report",
            "",
            f"- Questions: **{n}**",
            f"- Hit rate @{args.k}: **{hit_rate:.3f}** ({hits_at_k}/{n})",
            f"- MRR: **{mrr:.3f}**",
            "",
            "| id | result | expected_document | expected_pages | top1 |",
            "| --- | --- | --- | --- | --- |",
            *rows_md,
            "",
        ]
    )

    print("\n" + report)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(report, encoding="utf-8")
        print(f"Wrote {args.out}")

    return 0 if hit_rate > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
