# Evaluation (Phase 8)

Measure retrieval quality (and optionally answer faithfulness) against `questions.jsonl`.

## Question format

Each line in `questions.jsonl`:

```json
{
  "id": "sip-01",
  "question": "...",
  "expected_answer_summary": "...",
  "expected_document": "Cancellation-of-SIP-Registration.pdf",
  "expected_pages": [1]
}
```

`expected_document` must match `documents.filename`. `expected_pages` are 1-based PDF pages.

## One-command retrieval metrics

From the repo root (uses `apps/worker` venv + `.env`):

```bash
apps\worker\.venv\Scripts\python eval\run_retrieval_eval.py
```

Or via npm:

```bash
npm run eval:retrieval
```

Options:

```bash
apps\worker\.venv\Scripts\python eval\run_retrieval_eval.py --k 5 --out eval/reports/retrieval.md
```

Prints **hit rate @k** and **MRR**, plus a markdown table.

## Optional LLM-as-judge (answers + faithfulness)

Requires LLM keys in `apps/web/.env.local`.

```bash
apps\worker\.venv\Scripts\python eval\run_answer_judge.py --provider xai --limit 3
apps\worker\.venv\Scripts\python eval\run_answer_judge.py --provider anthropic --limit 3
```

Compare Grok vs Claude on faithfulness, citation format, latency, and token cost.

## Notes

- Embeddings use Voyage (`EMBEDDING_*` in worker `.env`). Rate limits can cause transient failures.
- Only **ready** documents with chunks are searchable. Re-ingest after changing chunk settings.
