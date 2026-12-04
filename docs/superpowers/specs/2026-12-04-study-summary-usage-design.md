# Note summaries, bigger tree drafts and an AI usage view

Approved by the owner on 2026-12-04 ("gas", per-note summaries, plus a usage
chart with reset times).

## Why

The "only part of your notes was read" warning came from limits set in this app
(40,000 characters per course), not from the model. Switching provider would not
have changed it.

## Approaches

| Way | Trade-off |
|---|---|
| **Raise limits, add summaries, optional stronger model for Study (picked)** | No new key or bill; longer requests |
| Add a second AI provider | New key, bill and code; does not fix the limit by itself |

## Decisions

- Tree drafts: 200,000 characters shared fairly (short notes pass their unused
  share to long ones), up to 60 concepts, optionally one chapter.
- Summaries are per note: overview, key points, key terms. Reviewed first; on
  save they sit in a callout at the top of the note and replace an earlier
  summary. The note's own text is never changed.
- `STUDY_MODEL` (optional secret) picks the model for Study; default is
  `GEMINI_MODEL`.
- Usage view: the app's own 50 requests per day (resets 00:00 UTC), requests and
  tokens per day, and Gemini's last refusal with when its quota resets
  (midnight Pacific for daily limits). Google offers no way to ask for the
  remaining Gemini quota, so the app never claims to know it.
- No database migration.
