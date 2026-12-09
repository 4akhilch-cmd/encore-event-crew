# DONE-AG-A2 — Live end-to-end hardening

Completed at 12:04 IST (well ahead of the 13:00 IST deadline).

## Tasks Done

- **Task 1 — Live runner (`scripts/live-run.ts`, `src/lib/transport.ts`, `tests/unit/lib-transport.test.ts`)**:
  - Added optional `baseUrl` parameter to `createHttpTransport(fetchFn = fetch, baseUrl = '')` (trailing slashes stripped) with unit test coverage.
  - Created `scripts/live-run.ts` running `runCrew` for the 3 required scenarios (Wedding 150 guests ₹6,00,000 +75d; Conference 400 guests ₹15,00,000 +40d; Birthday 30 guests ₹40,000 +9d).
- **Task 2 — Prompt, revision & event-message hardening (`src/lib/prompts.ts`, `src/core/orchestrator.ts`, unit tests)**:
  - Passed exact computed rule thresholds into `workstreamRules` (`MIN_CATERING_PER_GUEST * guests`, `5%` contingency floor, date window, target milestone/category/checklist counts) and formatted revision feedback with `[SEVERITY CODE] message` so Workhorse fixes all Devil's Advocate errors in 1 round.
  - Polished Agent room event messages for demos (item/category counts on `draft`, watch-out counts on `approve`, specific revision and completion messages).
  - Verified live revision against real Gemini: a deliberately broken budget failing `BUDGET_SUM_MISMATCH`, `CATERING_TOO_LOW`, and `NO_CONTINGENCY` was fixed by Gemini (`source: ai`) in 1 round (`Errors after round 1: []`, exact sum `₹6,00,000`).
- **Task 3 — Check & commit**: Ran `check.ps1 -SkipE2E` and committed only AG-A files.

## Live Run Summary

### 1. Deployed Site (`https://encore-event-crew.vercel.app`)

| Scenario                                  | Total Time | Source | Rounds (sched/budget/check) | Repaired | Counts (sched / budget / check) |
| ----------------------------------------- | ---------- | ------ | --------------------------- | -------- | ------------------------------- |
| Wedding (150 guests, ₹6,00,000, +75d)     | 6.48s      | `ai`   | `0 / 0 / 0`                 | `[]`     | 4 / 4 (₹6,00,000) / 12          |
| Conference (400 guests, ₹15,00,000, +40d) | 4.68s      | `ai`   | `0 / 0 / 0`                 | `[]`     | 4 / 5 (₹15,00,000) / 8          |
| Birthday (30 guests, ₹40,000, +9d)        | 6.35s      | `ai`   | `0 / 0 / 0`                 | `[]`     | 4 / 4 (₹40,000) / 9             |

### 2. Local Verification with Hardened Prompts & Messages (real `.env.local` Gemini key)

| Scenario                                  | Total Time | Source    | Rounds (sched/budget/check) | Repaired | Counts (sched / budget / check)             |
| ----------------------------------------- | ---------- | --------- | --------------------------- | -------- | ------------------------------------------- |
| Wedding (150 guests, ₹6,00,000, +75d)     | 5.96s      | `ai`      | `0 / 0 / 0`                 | `[]`     | 6 / 5 (₹6,00,000) / 12 (3 watch-outs each)  |
| Conference (400 guests, ₹15,00,000, +40d) | 4.94s      | `ai`      | `0 / 0 / 0`                 | `[]`     | 7 / 6 (₹15,00,000) / 12 (3 watch-outs each) |
| Birthday (30 guests, ₹40,000, +9d)        | 4.01s      | `mixed`\* | `0 / 0 / 0`                 | `[]`     | 4 / 5 (₹40,000) / 10                        |

\*The 3rd back-to-back run within 15 seconds hit a transient `http_429` on 2 critic calls (free-tier RPM burst across 21 consecutive calls); both degraded cleanly to rules-only review with zero errors. Single plans use 7 calls and finish in 4.7–6.5s (well under the 25s target).

### 3. Forced Revision Verification (real Gemini)

- Input: Wedding budget with 3 errors (`BUDGET_SUM_MISMATCH`, `CATERING_TOO_LOW`, `NO_CONTINGENCY`).
- Result after 1 revision: `source: ai`, `Errors after round 1: []`, `hasErrors: false`, `sum: 600000`.

## Check Summary (`check.ps1 -SkipE2E`)

- **ESLint**: 0 errors across the repo
- **typecheck**: PASS
- **unit+cov**: PASS — statements `99.68%`, branches `97.12%`, functions `100%`, lines `100%`
- **build**: PASS
