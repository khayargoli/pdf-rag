#!/usr/bin/env python3
"""Optional LLM-as-judge eval over questions.jsonl (faithfulness + correctness).

Uses the web app's LLM env (apps/web/.env.local) via HTTP to /api/chat is heavy;
instead calls xAI or Anthropic directly with retrieved context.

Usage:
  apps/worker/.venv/Scripts/python eval/run_answer_judge.py --provider xai
  apps/worker/.venv/Scripts/python eval/run_answer_judge.py --provider anthropic
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
WORKER = ROOT / "apps" / "worker"
WEB_ENV = ROOT / "apps" / "web" / ".env.local"
QUESTIONS_PATH = Path(__file__).resolve().parent / "questions.jsonl"

sys.path.insert(0, str(WORKER))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from dotenv import dotenv_values, load_dotenv  # noqa: E402

load_dotenv(WORKER / ".env")
web_vals = dotenv_values(WEB_ENV)
for key, value in web_vals.items():
    if value and key not in os.environ:
        os.environ[key] = value

from app.config import get_settings  # noqa: E402
from app.db import connect  # noqa: E402
from app.embeddings import VoyageEmbeddingClient  # noqa: E402
from run_retrieval_eval import (  # noqa: E402
    load_questions,
    resolve_user_id,
    retrieve,
)


JUDGE_PROMPT = """You grade an answer against expected facts and retrieved context.

Return ONLY JSON with keys:
  faithfulness: 0-2 (2=fully supported by context, 1=partial, 0=unsupported/invented)
  correctness: 0-2 (2=matches expected summary, 1=partial, 0=wrong)
  citation_ok: 0 or 1 (1 if answer uses [n] citations when context exists)
  notes: short string

Question: {question}
Expected summary: {expected}
Context:
{context}

Answer:
{answer}
"""


def complete_openai_compatible(
    *,
    base_url: str,
    api_key: str,
    model: str,
    prompt: str,
) -> tuple[str, dict[str, int], float]:
    started = time.perf_counter()
    response = httpx.post(
        f"{base_url.rstrip('/')}/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0,
        },
        timeout=90.0,
    )
    latency_ms = int((time.perf_counter() - started) * 1000)
    if response.status_code >= 400:
        raise RuntimeError(f"LLM error {response.status_code}: {response.text[:300]}")
    body = response.json()
    text = body["choices"][0]["message"]["content"]
    usage = body.get("usage") or {}
    tokens = {
        "input": int(usage.get("prompt_tokens") or 0),
        "output": int(usage.get("completion_tokens") or 0),
        "total": int(usage.get("total_tokens") or 0),
    }
    return text, tokens, latency_ms


def complete_anthropic(*, api_key: str, model: str, prompt: str) -> tuple[str, dict[str, int], float]:
    started = time.perf_counter()
    response = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        json={
            "model": model,
            "max_tokens": 800,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0,
        },
        timeout=90.0,
    )
    latency_ms = int((time.perf_counter() - started) * 1000)
    if response.status_code >= 400:
        raise RuntimeError(f"Anthropic error {response.status_code}: {response.text[:300]}")
    body = response.json()
    parts = body.get("content") or []
    text = "".join(p.get("text", "") for p in parts if p.get("type") == "text")
    usage = body.get("usage") or {}
    tokens = {
        "input": int(usage.get("input_tokens") or 0),
        "output": int(usage.get("output_tokens") or 0),
        "total": int(usage.get("input_tokens") or 0) + int(usage.get("output_tokens") or 0),
    }
    return text, tokens, latency_ms


def answer_with_context(provider: str, question: str, context: str) -> tuple[str, dict[str, int], float, str]:
    system = (
        "Answer ONLY from the context. Cite as [1], [2]. "
        "If missing, say 'Not found in your documents.'"
    )
    prompt = f"{system}\n\nContext:\n{context}\n\nQuestion: {question}\nAnswer:"
    if provider == "xai":
        api_key = os.environ.get("XAI_API_KEY", "")
        model = os.environ.get("XAI_MODEL", "grok-2-latest")
        base = os.environ.get("XAI_BASE_URL", "https://api.x.ai/v1")
        if not api_key:
            raise SystemExit("XAI_API_KEY missing in apps/web/.env.local")
        text, tokens, latency = complete_openai_compatible(
            base_url=base, api_key=api_key, model=model, prompt=prompt
        )
        return text, tokens, latency, model

    api_key = os.environ.get("ANTHROPIC_API_KEY", "")
    model = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-4-20250514")
    if not api_key or "your-" in api_key:
        raise SystemExit("ANTHROPIC_API_KEY missing in apps/web/.env.local")
    text, tokens, latency = complete_anthropic(api_key=api_key, model=model, prompt=prompt)
    return text, tokens, latency, model


def parse_judge_json(text: str) -> dict:
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end < 0:
        return {"faithfulness": 0, "correctness": 0, "citation_ok": 0, "notes": text[:200]}
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        return {"faithfulness": 0, "correctness": 0, "citation_ok": 0, "notes": text[:200]}


def main() -> int:
    parser = argparse.ArgumentParser(description="LLM answer + judge evaluation")
    parser.add_argument("--questions", type=Path, default=QUESTIONS_PATH)
    parser.add_argument("--provider", choices=["xai", "anthropic"], default="xai")
    parser.add_argument("--k", type=int, default=5)
    parser.add_argument("--limit", type=int, default=0, help="Optional cap on questions")
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument(
        "--sleep",
        type=float,
        default=21.0,
        help="Seconds between Voyage embeds (free tier ~3 RPM)",
    )
    args = parser.parse_args()

    questions = load_questions(args.questions)
    if args.limit > 0:
        questions = questions[: args.limit]

    get_settings.cache_clear()
    settings = get_settings()
    embedder = VoyageEmbeddingClient(settings)

    totals = {"faithfulness": 0, "correctness": 0, "citation_ok": 0, "latency": 0, "tokens": 0}
    rows: list[str] = []

    with connect(settings) as conn:
        user_id = resolve_user_id(conn, None)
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
            context_blocks = []
            for i, hit in enumerate(hits, start=1):
                context_blocks.append(
                    f"[{i}] {hit.filename} (page {hit.page_start})\n{hit.content}"
                )
            context = "\n\n".join(context_blocks) if context_blocks else "(empty)"

            answer, tokens, latency, model = answer_with_context(
                args.provider, q.question, context
            )
            judge_prompt = JUDGE_PROMPT.format(
                question=q.question,
                expected=q.expected_answer_summary,
                context=context,
                answer=answer,
            )
            if args.provider == "xai":
                judge_raw, _, _ = complete_openai_compatible(
                    base_url=os.environ.get("XAI_BASE_URL", "https://api.x.ai/v1"),
                    api_key=os.environ["XAI_API_KEY"],
                    model=model,
                    prompt=judge_prompt,
                )
            else:
                judge_raw, _, _ = complete_anthropic(
                    api_key=os.environ["ANTHROPIC_API_KEY"],
                    model=model,
                    prompt=judge_prompt,
                )
            grade = parse_judge_json(judge_raw)
            f_score = int(grade.get("faithfulness") or 0)
            c_score = int(grade.get("correctness") or 0)
            cite = int(grade.get("citation_ok") or 0)
            totals["faithfulness"] += f_score
            totals["correctness"] += c_score
            totals["citation_ok"] += cite
            totals["latency"] += latency
            totals["tokens"] += tokens["total"]

            print(f"[{q.id}] f={f_score} c={c_score} cite={cite} latency={latency}ms tokens={tokens['total']}")
            print(f"  answer: {answer[:160].replace(chr(10), ' ')}")
            rows.append(
                f"| {q.id} | {args.provider}/{model} | {f_score} | {c_score} | {cite} | {latency} | {tokens['total']} |"
            )

    n = max(len(questions), 1)
    report = "\n".join(
        [
            f"# Answer judge report ({args.provider})",
            "",
            f"- Questions: **{len(questions)}**",
            f"- Avg faithfulness (0-2): **{totals['faithfulness'] / n:.2f}**",
            f"- Avg correctness (0-2): **{totals['correctness'] / n:.2f}**",
            f"- Citation rate: **{totals['citation_ok'] / n:.2f}**",
            f"- Avg latency ms: **{totals['latency'] / n:.0f}**",
            f"- Total tokens: **{totals['tokens']}**",
            "",
            "| id | provider/model | faithfulness | correctness | citation_ok | latency_ms | tokens |",
            "| --- | --- | --- | --- | --- | --- | --- |",
            *rows,
            "",
        ]
    )
    print("\n" + report)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(report, encoding="utf-8")
        print(f"Wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
