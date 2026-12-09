# [PW] QUEUE-AG-A3 — Make the Devil's Advocate actually send work back (deadline 12:45 IST)

Problem: in every live run all workstreams were approved in round 0, so the demo never shows the send-back loop — the heart of the problem statement ("checks for mistakes and sends work back"). Same file ownership as before. Also note: `EVENT.minScheduleItems` is now 6 and `EVENT.minChecklistItems` is now 10 (config changed by the lead) — update any of your tests that assumed 4/8.

### Task 1 — Blocking AI review

- Critic model output: each issue gets `blocking: boolean` (true only for a concrete, fixable gap a real planner would reject: missing rain/backup plan for a likely-outdoor event, no vendor confirmation step, no accessibility/dietary step for large guest counts, budget missing a category the event type clearly needs, final week overloaded, etc.). Prompt: be strict and specific on a FIRST draft; at most ONE blocking issue per review; never invent numbers.
- `/api/critic`: blocking → `severity:'error'`, code `AI_BLOCKER`; others stay `AI_REVIEW` warnings. Max 3 issues total.
- Orchestrator: AI blockers count as errors for the send-back loop ONLY in rounds before the last; on the final round, downgrade remaining `AI_BLOCKER`s to warnings (never repair them; repair is for rule errors). Workhorse revision prompt must include the blocker text and fix it.
- Event message for a reject from an AI blocker: "Sent back the checklist: no rain backup for an outdoor wedding."

### Task 2 — Prove it live

Run `scripts/live-run.ts` against local dev or the live URL (I will redeploy after you commit; local `npm run dev` + `.env.local` is fine). Goal: most plans show ≥ 1 send-back and end approved; total time < 25 s. Mind the free-tier 429s (space runs ~20 s apart).

### Task 3

`check.ps1 -SkipE2E` green, commit only your files, write `briefs/DONE-AG-A3.md` with the live results table. Don't push or deploy.
