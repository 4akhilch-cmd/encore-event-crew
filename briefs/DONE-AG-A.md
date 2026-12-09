# DONE-AG-A — Backend: API + Gemini agents + orchestrator

Completed at 11:55 IST (well ahead of the 12:45 IST deadline).

## Tasks Done

- **Task 1 — Schemas (`src/lib/schemas.ts`, `tests/unit/lib-schemas.test.ts`)**: Added strict Zod request/model-output schemas and Gemini `Schema` objects for `EventInput`, Mastermind, Workhorse (schedule, budget, checklist), and Devil's Advocate critic, enforcing all `EVENT` limits.
- **Task 2 — Prompts (`src/lib/prompts.ts`, `tests/unit/lib-prompts.test.ts`)**: Added `MASTERMIND_PROMPT`, `WORKHORSE_PROMPT`, `DEVILS_ADVOCATE_PROMPT` and builders (`buildMastermindPrompt`, `buildWorkhorsePrompt`, `buildCriticPrompt`) with code-computed lead days & budget-per-guest and `<user_input>` wrapping for notes.
- **Task 3 — Endpoints (`api/mastermind.ts`, `api/workhorse.ts`, `api/critic.ts`, `src/lib/agent-utils.ts`, `vite.config.ts`, `tests/unit/api-agents.test.ts`)**: Implemented all three POST endpoints with `createPostHandler`, cache, rate limit, `maxDuration: 30`, server-side `today` clamping, string sanitisation, integer budget rounding, stable ids, and deterministic fallbacks. Registered routes in `vite.config.ts`.
- **Task 4 — Orchestrator & Transport (`src/core/orchestrator.ts`, `src/lib/transport.ts`, `tests/unit/core-orchestrator.test.ts`, `tests/unit/lib-transport.test.ts`)**: Implemented `runCrew` (parallel workstreams, review/reject/revise loop up to `EVENT.maxRevisionRounds`, rules repair, human-readable events, safe fallback, source aggregation) and `createHttpTransport`.
- **Task 5 — Green check**: Verified zero ESLint/Prettier issues on all AG-A files, `typecheck`, `unit+cov` (≥ 95% enforced), and `build`.
- **Task 6 — Cleanup**: Confirmed `src/ui/` no longer imports `AskResponse`; removed `api/ask.ts`, `src/core/fallback.ts`, Ask schemas, and `ask` from `API_ROUTES` (kept `api/health` tests in `tests/unit/api.test.ts`). Logged design decisions in `docs/DECISIONS.md`.

## Final Check Summary (`check.ps1 -SkipE2E`)

- `ESLint`: 0 errors across the repo (Prettier warnings remain only on 5 unowned files: `briefs/QUEUE-AG-*.md`, `src/config.ts`, `src/core/types.ts`).
- `typecheck`: PASS
- `unit+cov`: PASS
  - `coverage statements: 99.67%`
  - `coverage branches: 97.06%`
  - `coverage functions: 100%`
  - `coverage lines: 100%`
- `build`: PASS

## Unfinished

- None.
