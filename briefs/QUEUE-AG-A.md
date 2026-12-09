# [PW] QUEUE-AG-A — Backend: API + Gemini agents + orchestrator

Project: `C:\dev\promptwars-ss` (Vite + TypeScript strict + Vercel functions + Gemini). HARD DEADLINE: finish everything by **12:45 IST**. Work fast, commit after every task.

Read first, in this order: `docs/SPEC.md`, `AGENTS.md`, `src/core/types.ts` (the shared contract — do NOT change it; if you truly must, add fields only and note it in `docs/DECISIONS.md`), `src/config.ts`, then the template files `api/ask.ts`, `src/lib/*.ts` (they are your pattern: zod in, Gemini JSON schema, sanitise, deterministic fallback, cache, rate limit).

## You own ONLY these files

`api/**`, `src/lib/**`, `src/core/orchestrator.ts`, `vite.config.ts`, `tests/unit/api-*.test.ts`, `tests/unit/lib-*.test.ts`, `tests/unit/core-orchestrator.test.ts`, `docs/DECISIONS.md` (append only).
Two other agents work in this repo at the same time: AG-B owns `src/ui/**`, `src/main.ts`, `src/styles.css`, `index.html`, `public/**`, `tests/e2e/**`, `tests/demo/**`. AG-C owns `src/core/checks.ts`, `src/core/repair.ts`, `src/core/baseline.ts`, `src/core/dates.ts`, `tests/unit/core-*.test.ts` (except orchestrator), `README.md`, `docs/PROMPTS.md`, `docs/ARCHITECTURE.md`. Never edit their files. `git add` only your own files when committing (never `git add -A`).

## Functions AG-C is writing that you import (code against these exact signatures; they land in the first ~20 min)

- `src/core/baseline.ts`: `baselineMastermind(input: EventInput): MastermindPlan`, `baselineArtifact(input: EventInput, workstream: Workstream): Artifact`
- `src/core/checks.ts`: `checkArtifact(input: EventInput, artifact: Artifact): Issue[]`, `hasErrors(issues: readonly Issue[]): boolean`
- `src/core/repair.ts`: `repairArtifact(input: EventInput, artifact: Artifact): Artifact`
- `src/core/dates.ts`: `addDays(iso: string, days: number): string`, `daysBetween(fromIso: string, toIso: string): number`, `isIsoDate(s: string): boolean`
  If a file is not there yet when you need it, write your code + tests with `vi.mock` of that module and continue; do not create their files.

### Task 1 — Schemas (`src/lib/schemas.ts`)

Add zod schemas + Gemini `Schema` objects for: `EventInputSchema` (limits from `EVENT` in config: eventType enum, eventDate ISO + within today..today+3y, integer budget, integer guests, notes ≤ 300, today ISO), `MastermindRequestSchema {input}`, `WorkhorseRequestSchema {input, task, feedback (≤ 20 issues), previous? (artifact)}`, `CriticRequestSchema {input, artifact}`, plus model-output schemas: Mastermind output `{summary, tasks[3]{workstream,title,instructions}}`; Workhorse output per workstream (schedule items `{date,title,phase}`, budget lines `{category,amount,note}`, checklist items `{text,dueDate}`) — ids are added by code, not the model; Critic output `{issues[≤3]{message}}`. Use `z.strictObject`, `.max()` on every array/string (limits in `EVENT`). Keep the existing Ask schemas until Task 6.
Done when: unit tests cover valid + invalid bodies (bad date, past date, budget 0, guests 10001, unknown field, notes too long).

### Task 2 — Prompts (`src/lib/prompts.ts`)

Write three role prompts (exported constants + builder functions) that make the agents feel real and useful:

- **Mastermind**: "You are Mastermind, the lead planner of a three-agent event crew…" Breaks the event into exactly 3 tasks (schedule, budget, checklist) with concrete, event-specific instructions (mention event type, guest count, days until the event, budget per guest — compute these numbers in code and pass them in; the model must not compute them).
- **Workhorse**: completes ONE task. Gets the task, the numbers, and on revision the Devil's Advocate's issues verbatim + its previous draft, and must fix every issue. Budget: amounts must add up to exactly the budget (we still verify). Dates must be between today and the event date.
- **Devil's Advocate**: a sceptical reviewer; returns up to 3 short, specific warnings a planner would miss (e.g. "No rain backup for an outdoor December event", "Guest count needs a seating plan task"). Never praises.
  All user text (notes) only via `buildUserPrompt`/`wrapUserInput`. Keep `SYSTEM_INSTRUCTION` rules (untrusted input, no HTML).

### Task 3 — Endpoints `api/mastermind.ts`, `api/workhorse.ts`, `api/critic.ts`

Copy the `api/ask.ts` pattern exactly (createPostHandler, cache, rate limit, `generateJson`, sanitise every string with `sanitiseModelText`, fallback on ANY error via `classifyFallbackReason`). Server code adds ids (`sched-1`, `budget-1`, `check-1`…), clamps `today` to ±`EVENT.todayClampDays` of server date, rounds amounts to integers. Fallbacks: `baselineMastermind` / `baselineArtifact` / `[]`. Critic issues → `{code:'AI_REVIEW', severity:'warning', workstream: artifact.workstream}`. Add the routes to `API_ROUTES` in `vite.config.ts`. Add `export const config = { maxDuration: 30 }` in each file (Vercel).
Done when: `tests/unit/api-agents.test.ts` covers ai path (mock client), fallback on no key, fallback on throw, fallback on bad schema, 400 on bad body, 405 on GET.

### Task 4 — Orchestrator `src/core/orchestrator.ts`

`export async function runCrew(input: EventInput, transport: AgentTransport, onEvent: (e: AgentEvent) => void): Promise<FinalPlan>` exactly as SPEC section 5. Small pure helpers (≤ 40 lines each). Workstreams in parallel (`Promise.all`). Each transport call wrapped: on throw → baseline + emit `fallback`. Messages are human and specific, e.g. Mastermind `plan`: its summary; Devil's Advocate `reject`: "Sent back the budget: adds up to ₹6,42,000 — ₹42,000 over." (use the first error message + count), `approve`: "Approved the schedule after 1 revision." `source` = 'ai' if all ai, 'fallback' if none, else 'mixed'. Never throws.
Also export `createHttpTransport(fetchFn = fetch): AgentTransport` in `src/lib/transport.ts` (POST JSON to `/api/mastermind|workhorse|critic`, throws on non-2xx; the orchestrator's wrapper handles the throw).
Done when: `tests/unit/core-orchestrator.test.ts` with a fake transport covers: all approve first time; budget rejected then fixed in round 1; still wrong after 2 rounds → repaired; transport throws → fallback; events emitted in order; mixed source.

### Task 5 — Green check

Run `powershell -File C:\dev\hackathon-kit\scripts\check.ps1 -Path C:\dev\promptwars-ss -SkipE2E`. Fix only YOUR files. Coverage ≥ 95% on src/lib and src/core files you own.

### Task 6 — Cleanup (only if `src/ui` no longer imports `AskResponse`)

Delete `api/ask.ts`, `src/core/fallback.ts`, the Ask schemas and their tests; remove `ask` from `API_ROUTES`. Re-run the check.

## Finish

Write `briefs/DONE-AG-A.md`: tasks done, the check summary lines, anything unfinished. Rules: don't push, don't add dependencies, don't ask me questions — choose the simplest option that satisfies the spec and note it in `docs/DECISIONS.md`. If stuck > 3 attempts on one thing, note it and move on.
