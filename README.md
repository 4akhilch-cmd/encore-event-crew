# Encore — three AI agents plan your event

> Three AI agents plan your event, and one of them is paid to doubt the other two.

**Live app:** https://encore-event-crew.vercel.app
**Repository:** https://github.com/4akhilch-cmd/encore-event-crew

![Encore screenshot](docs/screenshot.png)

Built with Google Antigravity + Gemini.

---

## How Encore answers the brief

Every phrase in the problem statement maps directly to tested modules in this repository:

| Problem statement phrase                                     | Implementation (files & exported functions)                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Event type, date, budget and number of guests**            | `src/ui/form.ts` (`createEventForm`), `src/ui/form-fields.ts`, `src/ui/form-validate.ts` (`validateEventForm`), `src/lib/schemas.ts` (`EventInputSchema`), `src/config.ts` (`EVENT`)                                                                                                                                                                                                                                                    |
| **Mastermind** breaks down and assigns the task              | `api/mastermind.ts` (`createMastermindHandler`), `src/lib/prompts.ts` (`MASTERMIND_PROMPT`, `buildMastermindPrompt`), `src/core/baseline.ts` (`baselineMastermind`)                                                                                                                                                                                                                                                                     |
| **Workhorse** completes each step                            | `api/workhorse.ts` (`createWorkhorseHandler`), `src/lib/prompts.ts` (`WORKHORSE_PROMPT`, `buildWorkhorsePrompt`), `src/core/baseline.ts` (`baselineArtifact`), `src/core/orchestrator.ts` (`runCrew` parallel `Promise.all` workstreams)                                                                                                                                                                                                |
| **Devil's Advocate** checks for mistakes and sends work back | `src/core/checks.ts` (`checkArtifact`, `BUDGET_RULES`, `SCHEDULE_RULES`, `CHECKLIST_RULES`, `INPUT_RULES`), `api/critic.ts` (`createCriticHandler`, `AI_BLOCKER` + `AI_REVIEW`), `src/lib/prompts.ts` (`DEVILS_ADVOCATE_PROMPT`, `buildCriticPrompt`), `src/core/orchestrator.ts` (send-back loop, max 2 rounds), `src/core/repair.ts` (`repairArtifact`), `src/ui/agent-arguments.ts` (`extractArgumentThreads`, `createArgumentView`) |
| **Schedule**                                                 | `src/core/baseline.ts` (`baselineSchedule`), `src/core/check-rules-timeline.ts` (`SCHEDULE_RULES`), `src/ui/tab-schedule-budget.ts` (`buildSchedulePanel`), `src/ui/export.ts` (RFC 5545 `.ics` export)                                                                                                                                                                                                                                 |
| **Budget split**                                             | `src/core/baseline.ts` (`baselineBudget`), `src/core/check-rules-budget.ts` (`BUDGET_RULES`), `src/core/repair-budget.ts` (`repairBudget`), `src/ui/tab-schedule-budget.ts` (`buildBudgetPanel`), `src/ui/insights.ts` (`computeBudgetInsights`)                                                                                                                                                                                        |
| **Checklist**                                                | `src/core/baseline.ts` (`baselineChecklist`), `src/core/check-rules-timeline.ts` (`CHECKLIST_RULES`), `src/ui/tab-checklist-trail.ts` (`buildChecklistPanel`), `src/ui/insights.ts` (`classifyChecklistDue`)                                                                                                                                                                                                                            |

---

## Problem statement

Planning an event means juggling the schedule, budget and tasks, and mistakes are easy to miss — a budget table that quietly overshoots by ₹42,000, a milestone scheduled after the event date, or zero contingency reserve.

**Encore** takes four inputs — **event type, date, budget (₹) and number of guests** (plus optional notes) — and runs a three-agent crew to deliver a verified **schedule, budget split and checklist**:

- **Mastermind** breaks down the event into three concrete workstream briefs with exact lead-time and per-guest figures.
- **Workhorse** drafts each deliverable in parallel and revises when work is sent back.
- **Devil's Advocate** checks every draft for mathematical, chronological and practical mistakes — blocking drafts on deterministic rule errors or a critical `AI_BLOCKER` send-back with specific reasons — and triggers deterministic rule repair if rule errors remain after two revision rounds.

---

## How the three agents work

```mermaid
flowchart TD
  U["User input (event type, date, budget ₹, guests)"] --> M["Mastermind (/api/mastermind)"]
  M -->|"3 tasks: schedule, budget, checklist"| P["Run 3 workstreams in parallel"]
  P --> W["Workhorse drafts deliverable (/api/workhorse)"]
  W --> DA["Devil's Advocate review: core/checks.ts + /api/critic (short-circuited on rule error)"]
  DA -->|"0 error issues"| OK["Stamp APPROVED"]
  DA -->|"Rule error or AI_BLOCKER & round ≤ 2"| SB["Stamp SENT BACK + revise via Workhorse"]
  SB --> DA
  DA -->|"Rule errors remain after round 2"| RP["Deterministic auto-fix (core/repair.ts) + REPAIRED BY RULES"]
  OK --> OUT["FinalPlan: Schedule + Budget split + Checklist + Review trail"]
  RP --> OUT
```

---

## Evaluation evidence

All metrics below are reproducible directly from this repository (`npm run check` and `scripts/live-run.ts`):

- **Unit & property tests:** **342 passing tests across 16 test files** (including 170 property-style matrix tests in `tests/unit/core-properties.test.ts` covering all 7 event types × 6 lead horizons including event-today × min/max budgets and 1–10,000 guests). All Gemini calls are mocked so the unit suite runs offline without network or API key.
- **Code coverage (`vitest` v8 on `api/`, `src/core/`, `src/lib/`):** **99.70% statements, 96.94% branches, 100% functions, 100% lines** (strict gate in `vitest.config.ts`: ≥ 95% on all four metrics).
- **Accessibility & E2E (`@axe-core/playwright`):** **10/10 Playwright tests passing** with **0 axe violations of any severity** (`critical`, `serious`, `moderate`, `minor`) and ≤ 1 px horizontal overflow across empty form, active running Agent Room (`aria-busy="true"`), populated results, `#plan=` share-link hydration, `360 px` mobile, and `200%` zoom (`640×360`). All colour tokens pass ≥ 5.5:1 contrast (documented in `src/styles.css`).
- **Security controls:** Server-only `GEMINI_API_KEY` (`process.env`), strict `zod` schemas (`z.strictObject`), `<user_input>` prompt-injection isolation, `textContent`-only DOM (no `innerHTML`/`eval`/inline scripts), strict CSP & security headers (`vercel.json`), `413` body-size limit (16 KB), `415` `Content-Type` enforcement (`application/json`), per-IP sliding-window rate limiting, and dedicated regression tests (`tests/unit/lib-security-efficiency.test.ts`).
- **Efficiency & live Gemini runs (`briefs/DONE-AG-A3.md`):** Three workstreams execute in parallel (`Promise.all`), `/api/critic` is short-circuited whenever deterministic rules already force a send-back, responses use normalised-key LRU caching (`src/lib/cache.ts`), and Gemini calls enforce a 10 s timeout. Measured live runs against real Gemini (`gemini-flash-lite-latest`):
  - **Wedding (150 guests, ₹6,00,000, +75 days):** `10.18 s`, source `ai`, 1 send-back round per workstream, `repaired: []`, exact ₹6,00,000 sum.
  - **Conference (400 guests, ₹15,00,000, +40 days):** `7.78 s`, source `ai`, 1 send-back round per workstream, `repaired: []`, exact ₹15,00,000 sum.
  - **Birthday (30 guests, ₹40,000, +9 days):** `5.34 s`, source `mixed` (clean fallback on free-tier 429), 1 send-back on schedule & budget, `repaired: []`, exact ₹40,000 sum.

---

## Features

- **Live Agent Room & Argument View:** Watch Mastermind, Workhorse and Devil's Advocate collaborate in real time with status badges, `SENT BACK` → `Fixed` argument threads (`src/ui/agent-arguments.ts`), workstream progress and `APPROVED` / `REPAIRED BY RULES` stamps.
- **Real send-back loop:** Parallel revision loops across all three workstreams (`Promise.all`), capped at 2 rounds so runs stay fast and bounded.
- **Phase-grouped Schedule:** Chronological milestones across `planning`, `booking`, `final-week` and `event-day`, compressed automatically for short-notice events (< 14 days away).
- **Exact-rupee Budget Split & Insight Strip:** Visual bar breakdown, per-guest cost / contingency % / largest-category summary (`src/ui/insights.ts`), and `en-IN` rupee table enforcing realistic per-guest catering floors and a ≥ 5 % contingency buffer.
- **Persistent Checklist with Countdown:** Interactive tasks with due dates within `[today, eventDate]`, countdown badges (`Overdue`, `Due today`, `Due in N days`), saved locally per event in `localStorage`.
- **Audit Review Trail:** Full transparency into every rejection reason, revision round and rule repair.
- **Shareable Link, Export & Demo:** Copy a validated `#plan=` share link (`src/ui/share.ts`), copy the full plan as plain text, download an RFC 5545 `.ics` calendar file, print a clean summary sheet, or click **Try an example** (150-guest wedding, ₹6,00,000, 75 days out).

---

## Rules decide, AI explains

Encore separates deterministic truth from natural-language generation (see [docs/AGENTS-DESIGN.md](docs/AGENTS-DESIGN.md) for the complete protocol and rule table):

1. **Deterministic truth (`src/core/`):**
   - `src/core/dates.ts` performs UTC-only ISO `YYYY-MM-DD` validation, day math, clamping and `en-IN` formatting without local-timezone or DST drift.
   - `src/core/checks.ts`, `src/core/check-rules-budget.ts`, and `src/core/check-rules-timeline.ts` implement 18 declarative rule specs (`BUDGET_SUM_MISMATCH`, `CATERING_TOO_LOW`, `NO_CONTINGENCY`, `SCHEDULE_AFTER_EVENT`, `SCHEDULE_NO_EVENT_DAY`, `CHECKLIST_TOO_SHORT`, etc.). The AI critic can never waive or approve a draft that fails a rule error; it can only tighten review by adding `AI_REVIEW` warnings or blocking a flawed draft with an `AI_BLOCKER` send-back.
   - `src/core/repair.ts` and `src/core/repair-budget.ts` guarantee an error-free deliverable if any rule error survives round 2 — dropping negatives, enforcing catering and 5 % contingency floors when affordable, rescaling integer rupees so the last line absorbs rounding, clamping/sorting dates and topping up from baseline.
   - `src/core/baseline.ts` (with `event-templates-social.ts` and `event-templates-pro.ts`) generates a complete, event-specific plan offline when no API key is configured or if a network call fails.
2. **AI reasoning & phrasing (`api/` + `src/lib/`):**
   - Gemini (`gemini-flash-lite-latest`) tailors task breakdowns, milestone titles, category notes and practical blind-spot critiques to the user's event context.

---

## Security

- **Server-only secrets:** `GEMINI_API_KEY` is read exclusively in serverless handlers (`process.env`) and never bundled into client assets.
- **Strict schema validation:** Every HTTP request body and every Gemini JSON response is validated with `zod` (`z.strictObject`, array caps and string length caps from `src/config.ts`).
- **Prompt-injection isolation:** Free-text user notes are stripped of HTML/control characters and wrapped inside `<user_input>...</user_input>` delimiters with explicit system instructions to treat them solely as untrusted data.
- **Safe DOM rendering:** All UI rendering uses `textContent` and DOM constructors — `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, inline scripts and inline event handlers are banned by ESLint and Content Security Policy (`vercel.json`).
- **Abuse protection:** Per-IP sliding-window rate limiting, 16 KB request body limit (`413`), JSON `Content-Type` enforcement (`415`), 10 s model timeout and bounded LRU response caching.

---

## Accessibility

- **WCAG 2.2 AA compliant:** Verified automatically with `@axe-core/playwright` asserting **zero violations of any severity** across empty-form, running Agent Room, results, share-link hydration, `360 px` mobile, and `200%` zoom states.
- **Screen-reader friendly:** Top-level `<header>`, `<main>`, and `<footer>` landmarks, skip link, explicit `<label>` associations, inline validation linked via `aria-describedby`, `aria-busy` on the running Agent Room, `aria-live="polite"` log, and automatic focus handoff to `#results-heading` when a plan completes.
- **Full keyboard navigation:** WAI-ARIA `tablist` / `tab` / `tabpanel` pattern with arrow-key switching and high-contrast visible focus rings.
- **Responsive & calm:** Tested down to `360 px` viewport width and `200%` zoom, honours `prefers-reduced-motion`, and documents ≥ 5.5:1 colour-token contrast ratios in `src/styles.css`.

---

## Testing

```bash
npm test                # Run Vitest unit suite (342 tests across 16 files)
npm run test:coverage   # Run unit tests with enforced ≥ 95% coverage gate
npm run lint            # ESLint (strict-type-checked + JSDoc + 40-line cap) & Prettier
npm run typecheck       # TypeScript strict + noUncheckedIndexedAccess
npm run e2e             # Playwright end-to-end journey + zero-violation axe-core WCAG 2.2 AA checks
npm run check           # Full gate: lint + typecheck + coverage + build + e2e
```

---

## Tech stack

- **Frontend:** TypeScript 6 (`strict`, `noUncheckedIndexedAccess`), Vite 8, vanilla ES modules & CSS custom properties (zero UI frameworks, zero CDN dependencies)
- **Backend:** Vercel Serverless Functions (`api/mastermind.ts`, `api/workhorse.ts`, `api/critic.ts`, `api/health.ts`)
- **AI & Validation:** Google Gemini (`@google/genai`, `gemini-flash-lite-latest`), `zod` 4
- **Quality & Testing:** Vitest 5 + `@vitest/coverage-v8`, Playwright + `@axe-core/playwright`, ESLint 10 (`strictTypeChecked`), Prettier

---

## Run locally

```bash
npm ci
cp .env.example .env.local
# Edit .env.local and set GEMINI_API_KEY=your_key_here (or leave blank to test offline deterministic mode)
npm run dev
```

---

## Project structure

```text
├── api/
│   ├── mastermind.ts            # POST /api/mastermind — 3-workstream task breakdown
│   ├── workhorse.ts             # POST /api/workhorse  — draft or revise one deliverable
│   ├── critic.ts                # POST /api/critic     — Devil's Advocate AI_BLOCKER + AI_REVIEW
│   └── health.ts                # GET  /api/health     — readiness probe
├── docs/
│   ├── AGENTS-DESIGN.md         # 3-agent prompts, send-back protocol, 20 issue codes & rule design
│   ├── ARCHITECTURE.md          # Request flow, parallel loop, critic short-circuit & fallbacks
│   ├── DECISIONS.md             # Engineering trade-offs & edge-case choices
│   ├── PROMPTS.md               # Build-time team briefs & runtime Gemini prompts
│   └── SPEC.md                  # Product specification & contract limits
├── src/
│   ├── config.ts                # Centralised constants, shares, minimums & limits
│   ├── main.ts                  # App bootstrap
│   ├── styles.css               # Control-room theme, contrast-verified tokens & print styles
│   ├── core/
│   │   ├── types.ts             # Shared TypeScript contract across API, rules & UI
│   │   ├── dates.ts             # UTC-safe ISO date validation, math & formatting
│   │   ├── text-utils.ts        # Shared en-IN ₹ formatting & key normalisation
│   │   ├── baseline.ts          # Deterministic offline planner across all 7 event types
│   │   ├── event-templates-*.ts # Domain templates for social & professional events
│   │   ├── checks.ts            # Pure Devil's Advocate rule engine & exported wrappers
│   │   ├── check-rules-*.ts     # Declarative RuleSpec tables (budget, timeline, input)
│   │   ├── repair.ts            # Deterministic schedule/checklist repair & entry point
│   │   ├── repair-budget.ts     # Exact-rupee budget repair with catering & contingency floors
│   │   └── orchestrator.ts      # Parallel 3-agent crew loop, critic short-circuit & emitter
│   ├── lib/
│   │   ├── agent-utils.ts       # Shared createAgentEndpoint factory & date clamping
│   │   ├── cache.ts             # Normalised-key bounded LRU cache
│   │   ├── gemini*.ts           # Timeout-bounded Gemini JSON client, schemas & error mapping
│   │   ├── http.ts & http-io.ts # Rate-limited, 413/415-guarded, zod-validated POST handler
│   │   ├── model-schemas.ts     # Strict zod model output schemas
│   │   ├── orchestrator-*.ts    # Transport wrappers & plan assembly helpers
│   │   ├── prompts.ts           # Role system instructions & <user_input> builders
│   │   ├── ratelimit.ts         # Per-IP sliding-window rate limiter
│   │   ├── sanitise.ts          # HTML/control stripping & prompt-injection guards
│   │   ├── schemas.ts           # Request/response zod schemas
│   │   └── transport.ts         # Browser HTTP transport for runCrew
│   └── ui/                      # 16 focused vanilla DOM modules (form, Agent Room, arguments, tabs, share, insights, exports)
└── tests/
    ├── unit/                    # 16 offline Vitest suites (core, properties, lib, security, api, ui)
    └── e2e/                     # Playwright user journey & zero-violation axe-core a11y specs
```

---

Built with Google Antigravity + Gemini.
