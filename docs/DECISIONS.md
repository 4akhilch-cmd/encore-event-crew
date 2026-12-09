# Decisions

When the spec is unclear, the simplest option that satisfies it is chosen and noted here.

## Rules Engine & Dates (AG-C)

- **`formatDateLong` (`src/core/dates.ts`):** Node ICU's `Intl.DateTimeFormat('en-IN')` inserts a comma after the month (`"Sat, 21 Feb, 2026"`). Using `formatToParts` in UTC guarantees `"Sat, 21 Feb 2026"` across runtimes while preserving `en-IN` locale tokens.
- **`LOW_BUDGET_PER_GUEST` threshold (`src/core/checks.ts`):** Derived directly from `Math.ceil(MIN_CATERING_PER_GUEST[eventType] / BUDGET_SHARES[eventType].Catering)` so the warning fires if and only if the standard category share cannot meet the event type's per-guest catering floor, introducing zero extra magic constants.
- **Input-level `Issue.workstream`:** Mapped `SHORT_NOTICE` to `'schedule'` and `LOW_BUDGET_PER_GUEST` to `'budget'` to conform to the shared `Issue` interface without modifying `src/core/types.ts`.
- **Unaffordable floor fallback (`src/core/repair.ts`):** When `MIN_CATERING_PER_GUEST * guests + 5% contingency <= budget`, both floors are enforced and remaining rupees scale proportionally across lines with `Contingency` last absorbing integer rounding. When total budget cannot simultaneously afford both floors, `Contingency` keeps `min(budget, ceil(5%))` and the remaining budget scales proportionally across `Catering` and other categories so the sum remains exact and non-negative.

## Backend (AG-A)

- **Server-side `today` clamping (`src/lib/agent-utils.ts`)**: When clamping client-supplied `today` to `±EVENT.todayClampDays` of server UTC time causes `eventDate < today`, `eventDate` is also clamped up to `today` so downstream prompts and deterministic baseline generation never receive a negative lead time.
- **Mastermind task ids**: Server assigns stable ids `task-schedule`, `task-budget`, `task-checklist` and rejects/falls back if Gemini returns duplicate workstreams or empty sanitised text.
- **Orchestrator revision round 2 approval**: After the final revision round (`EVENT.maxRevisionRounds`), `runCrew` re-runs `checkArtifact`; if errors remain it calls `repairArtifact` and emits `repair`, otherwise it emits `approve` for that revision count.
- **Legacy `/api/ask` cleanup**: Removed `api/ask.ts`, `src/core/fallback.ts`, and Ask schemas once `src/ui/` no longer referenced `AskResponse`; retained `api/health` tests in `tests/unit/api.test.ts`.
