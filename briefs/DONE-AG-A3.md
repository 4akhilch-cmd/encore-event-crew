# DONE-AG-A3 — Blocking Devil's Advocate AI review

Completed at 12:09 IST (well ahead of the 12:45 IST deadline).

## Tasks Done

- **Task 1 — Blocking AI review (`src/lib/schemas.ts`, `src/lib/prompts.ts`, `api/critic.ts`, `src/core/orchestrator.ts`)**:
  - Added `blocking: boolean` to `CriticModelOutputSchema` and `CRITIC_GEMINI_SCHEMA`.
  - Updated `DEVILS_ADVOCATE_PROMPT` and `buildCriticPrompt` to be strict and specific on first drafts, marking at most one concrete, fixable gap as `blocking=true`, and updated `buildWorkhorsePrompt` so revisions directly address `AI_BLOCKER` gaps while preserving numeric rules.
  - Updated `api/critic.ts` to emit at most one `AI_BLOCKER` (`severity: 'error'`) per review and `AI_REVIEW` (`severity: 'warning'`) for remaining issues (max 3 total).
  - Updated `src/core/orchestrator.ts` so `AI_BLOCKER` triggers a send-back only in rounds before the final round (`round < EVENT.maxRevisionRounds`), downgrading any remaining `AI_BLOCKER` on the final round to a warning without triggering deterministic `repairArtifact`.
  - Updated unit tests (`lib-schemas.test.ts`, `lib-prompts.test.ts`, `api-agents.test.ts`, `core-orchestrator.test.ts`) for `blocking`, `AI_BLOCKER`, and the updated `EVENT.minScheduleItems = 6` / `EVENT.minChecklistItems = 10` limits.
- **Task 2 — Live verification (`scripts/live-run.ts`)**:
  - Added a 20s pause between scenarios in `scripts/live-run.ts` (configurable via `LIVE_RUN_PAUSE_MS`) and ran all 3 scenarios against local Vite dev with the real Gemini key in `.env.local`.
- **Task 3 — Check & commit**:
  - Ran `check.ps1 -SkipE2E` (all AG-A checks green) and committed only AG-A files (not pushed).

## Live Run Results (Local Vite + `.env.local` real Gemini)

| Scenario                                  | Total Time | Source    | Rounds (sched/budget/check) | Repaired | Counts (sched / budget / check) | Sample Send-Backs                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ---------- | --------- | --------------------------- | -------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wedding (150 guests, ₹6,00,000, +75d)     | 10.18s     | `ai`      | `1 / 1 / 1`                 | `[]`     | 7 / 7 (₹6,00,000) / 11          | Budget: "Outdoor lawn in February needs a rain backup tent allocation." Checklist: "Marquee tent rental is left to late December; book the indoor weather backup now." Schedule: "Missing a wet weather backup plan for the February outdoor lawn ceremony."                  |
| Conference (400 guests, ₹15,00,000, +40d) | 7.78s      | `ai`      | `1 / 1 / 1`                 | `[]`     | 7 / 7 (₹15,00,000) / 13         | Schedule: "Final attendee count on Jan 10 is too late for catering and seating numbers." Budget: "Catering at ₹300 per guest for 400 attendees is insufficient for meals and refreshments." Checklist: "Missing dietary restrictions and accessibility check for 400 guests." |
| Birthday (30 guests, ₹40,000, +9d)        | 5.34s      | `mixed`\* | `1 / 1 / 0`                 | `[]`     | 6 / 6 (₹40,000) / 12            | Schedule: "No rain or cold weather backup included for the December rooftop event." Budget: "Outdoor rooftop in December lacks a rain/wind backup weather reserve."                                                                                                           |

\*The 3rd consecutive full run hit transient free-tier `http_429` limits on some calls and degraded cleanly; all 3 scenarios showed real Devil's Advocate send-backs, ended approved in ≤ 1 revision with `repaired: []`, and finished in 5.34s–10.18s (well under the 25s budget).

## Check Summary (`check.ps1 -SkipE2E`)

- **ESLint**: 0 errors across the repo (Prettier warnings remain only on 3 unowned files: `briefs/QUEUE-AG-A2.md`, `briefs/QUEUE-AG-A3.md`, `CLAUDE.md`)
- **typecheck**: PASS
- **unit+cov**: PASS — statements `99.68%`, branches `97.36%`, functions `100%`, lines `100%`
- **build**: PASS
