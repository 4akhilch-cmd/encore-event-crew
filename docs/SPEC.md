# Encore — Spec

> Three AI agents plan your event, and one of them is paid to doubt the other two.

## 1. Problem statement (organiser's exact words, PromptWars × Syntax Squad, 9 Dec 2026)
"Planning an event means juggling the schedule, budget and tasks, and mistakes are easy to miss. Build and deploy a web app where the user enters the **event type, date, budget and number of guests**, and three AI agents create a **schedule, budget split and checklist**:
- **Mastermind:** breaks down and assigns the task
- **Workhorse:** completes each step
- **Devil's Advocate:** checks for mistakes and sends work back"

Submission: public GitHub repo (code + prompts + README), live deployed URL, LinkedIn post. Deadline 14:00 IST.

## 2. Judging → where we prove it
Likely auto-scored on Code Quality, Security, Efficiency, Testing, Accessibility, Problem Statement Alignment.

| Criterion | Evidence |
|---|---|
| Problem alignment | The 4 required inputs → 3 named agents → 3 required outputs. The send-back loop is real and visible in the UI ("Agent room" log). |
| Code quality | Strict TS, pure functions ≤ 40 lines, JSDoc, constants in `src/config.ts`, one shared contract in `src/core/types.ts`. |
| Security | Key only server-side, zod on every request and model output, `<user_input>` wrapping, rate limit, CSP, textContent only. |
| Efficiency | 3 workstreams run in parallel; per-call cache; rules answer instantly; max 2 revision rounds. |
| Testing | Vitest ≥ 95% coverage on `src/core` + `src/lib`; Playwright e2e + axe. |
| Accessibility | WCAG 2.2 AA, live region announces agent progress, keyboard-only flow, 360 px. |

## 3. Main journey (the demo)
1. User picks **event type** (wedding, birthday, conference, corporate, party, meetup, other), **date**, **budget (₹)**, **guests**, optional notes (≤ 300 chars). A "Try an example" button fills a wedding: 150 guests, ₹6,00,000, 75 days from today.
2. Clicks **Plan my event**. The **Agent room** opens: three agent cards (Mastermind, Workhorse, Devil's Advocate) with live status, and a chronological log.
3. Mastermind posts its breakdown: 3 assigned tasks (schedule / budget / checklist) with instructions.
4. Workhorse drafts each workstream (in parallel). Devil's Advocate reviews each draft: rule checks + AI review. When it finds an error it **rejects with reasons** ("Budget adds up to ₹6,42,000, ₹42,000 over"), the Workhorse revises, and the Devil's Advocate re-checks. Max 2 revision rounds; anything still wrong is **auto-repaired by the rules engine** and labelled "Repaired by rules".
5. Results: **Schedule** (timeline grouped by phase), **Budget split** (bar chart + table; always sums exactly to the budget), **Checklist** (tickable, saved in localStorage, with due dates). A **Review trail** shows every rejection and fix.
6. Export: **Copy as text**, **Download .ics** (schedule into a calendar), **Print**.

## 4. Rules decide, AI explains
- `src/core/checks.ts` (Devil's Advocate rules) decides what is wrong. Deterministic. The AI critic can only ADD warnings; it can never approve what the rules reject.
- `src/core/repair.ts` makes the final numbers correct (budget sums exactly, dates inside [today, eventDate], sorted, de-duplicated).
- `src/core/baseline.ts` builds a complete plan with no AI (fallback and no-key demo).
- Gemini writes the Mastermind breakdown, the Workhorse drafts (titles, notes, task wording, proposed amounts) and the Devil's Advocate's extra warnings.

## 5. Agent loop (`src/core/orchestrator.ts`, `runCrew(input, transport, onEvent)`)
```
mastermind(input) → plan.tasks (one per workstream; missing ones filled from baseline)
for each workstream IN PARALLEL:
  draft = workhorse(input, task, feedback=[])
  for round = 1..EVENT.maxRevisionRounds:
    issues = checks(input, draft) ++ critic(input, draft)   // AI issues are warnings only
    if no 'error' issues → emit approve; break
    emit reject(issues); draft = workhorse(input, task, feedback=issues, previous=draft); emit revise
  if checks still has errors → draft = repair(input, draft); emit repair
assemble FinalPlan (rounds, repaired, events, source)
```
Every step emits an `AgentEvent` (see `types.ts`) so the UI streams the log. A transport failure falls back to `baseline` for that step (emit `fallback`) and the run continues. The run never throws to the UI.

## 6. API (Vercel functions, POST JSON, zod-validated, rate-limited)
| Route | Body | Response |
|---|---|---|
| `/api/mastermind` | `{ input: EventInput }` | `{ source, plan: MastermindPlan }` |
| `/api/workhorse` | `{ input, task, feedback: Issue[], previous?: Artifact }` | `{ source, artifact: Artifact }` |
| `/api/critic` | `{ input, artifact }` | `{ source, issues: Issue[] }` (always severity `warning`, code `AI_REVIEW`, max 3) |
| `/api/health` | – | existing |
Each falls back to `baseline` / `[]` on any AI failure. Model `gemini-flash-lite-latest`, 10 s budget per call.

## 7. Validation limits (in `src/config.ts` → `EVENT`)
budget 1,000–100,000,000 ₹ (integer); guests 1–10,000; today ≤ date ≤ today + 3 years; notes ≤ 300 chars; `today` clamped to ±1 day of server time. Arrays: schedule ≤ 20, budget ≤ 12, checklist ≤ 25, text fields ≤ 160 chars.

## 8. Out of scope
Accounts, login, database, vendor search, payments, real bookings, multi-currency.

## 9. Quality bars
Coverage ≥ 95% on `src/core` and `src/lib`; zero serious axe violations; CSP unchanged (no inline code); works at 360 px; `npm run check` green.
