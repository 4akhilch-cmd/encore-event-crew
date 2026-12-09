# Encore — three AI agents plan your event

> Three AI agents plan your event, and one of them is paid to doubt the other two.

**Live app:** https://encore-event-crew.vercel.app
**Repository:** https://github.com/4akhilch-cmd/encore-event-crew

![Encore screenshot](docs/screenshot.png)

Built with Google Antigravity + Gemini.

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
  W --> DA["Devil's Advocate review: core/checks.ts + /api/critic"]
  DA -->|"0 error issues"| OK["Stamp APPROVED"]
  DA -->|"Rule error or AI_BLOCKER & round ≤ 2"| SB["Stamp SENT BACK + revise via Workhorse"]
  SB --> DA
  DA -->|"Rule errors remain after round 2"| RP["Deterministic auto-fix (core/repair.ts) + REPAIRED BY RULES"]
  OK --> OUT["FinalPlan: Schedule + Budget split + Checklist + Review trail"]
  RP --> OUT
```

---

## Features

- **Live Agent Room:** Watch Mastermind, Workhorse and Devil's Advocate collaborate in real time with status badges, workstream progress and `SENT BACK`, `APPROVED` and `REPAIRED BY RULES` stamps.
- **Real send-back loop:** Parallel revision loops across all three workstreams (`Promise.all`), capped at 2 rounds so runs stay fast and bounded.
- **Phase-grouped Schedule:** Chronological milestones across `planning`, `booking`, `final-week` and `event-day`, compressed automatically for short-notice events (< 14 days away).
- **Exact-rupee Budget Split:** Visual bar breakdown and table formatted in Indian rupees (`en-IN`), enforcing realistic per-guest catering floors and a ≥ 5 % contingency buffer.
- **Persistent Checklist:** Interactive tasks with due dates within `[today, eventDate]`, saved locally per event in `localStorage`.
- **Audit Review Trail:** Full transparency into every rejection reason, revision round and rule repair.
- **One-click Export & Demo:** Copy the full plan as plain text, download an RFC 5545 `.ics` calendar file, print a clean summary sheet, or click **Try an example** (150-guest wedding, ₹6,00,000, 75 days out).

---

## Rules decide, AI explains

Encore separates deterministic truth from natural-language generation:

1. **Deterministic truth (`src/core/`):**
   - `src/core/dates.ts` performs UTC-only ISO `YYYY-MM-DD` validation, day math, clamping and `en-IN` formatting without local-timezone or DST drift.
   - `src/core/checks.ts` runs 18 pure rule functions (`BUDGET_SUM_MISMATCH`, `CATERING_TOO_LOW`, `NO_CONTINGENCY`, `SCHEDULE_AFTER_EVENT`, `SCHEDULE_NO_EVENT_DAY`, `CHECKLIST_TOO_SHORT`, etc.). The AI critic can never waive or approve a draft that fails a rule error; it can only tighten review by adding `AI_REVIEW` warnings or blocking a flawed draft with an `AI_BLOCKER` send-back.
   - `src/core/repair.ts` guarantees an error-free deliverable if any rule error survives round 2 — dropping negatives, enforcing catering and 5 % contingency floors when affordable, rescaling integer rupees so the last line absorbs rounding, clamping/sorting dates and topping up from baseline.
   - `src/core/baseline.ts` generates a complete, event-specific plan offline when no API key is configured or if a network call fails.
2. **AI reasoning & phrasing (`api/` + `src/lib/`):**
   - Gemini (`gemini-flash-lite-latest`) tailors task breakdowns, milestone titles, category notes and practical blind-spot warnings to the user's event context.

---

## Security

- **Server-only secrets:** `GEMINI_API_KEY` is read exclusively in serverless handlers (`process.env`) and never bundled into client assets.
- **Strict schema validation:** Every HTTP request body and every Gemini JSON response is validated with `zod` (`z.strictObject`, array caps and string length caps from `src/config.ts`).
- **Prompt-injection isolation:** Free-text user notes are stripped of HTML/control characters and wrapped inside `<user_input>...</user_input>` delimiters with explicit system instructions to treat them solely as untrusted data.
- **Safe DOM rendering:** All UI rendering uses `textContent` and DOM constructors — `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, inline scripts and inline event handlers are banned by ESLint and Content Security Policy (`vercel.json`).
- **Abuse protection:** Per-IP sliding-window rate limiting, 16 KB request body limit, 10 s model timeout and bounded LRU response caching.

---

## Accessibility

- **WCAG 2.2 AA compliant:** Verified automatically on both empty-form and results states using `@axe-core/playwright`.
- **Screen-reader friendly:** Explicit `<label>` associations, inline validation linked via `aria-describedby`, and an `aria-live="polite"` Agent Room log.
- **Full keyboard navigation:** WAI-ARIA `tablist` / `tab` / `tabpanel` pattern with arrow-key switching and high-contrast visible focus rings.
- **Responsive & calm:** Tested down to `360 px` viewport width and honours `prefers-reduced-motion`.

---

## Testing

```bash
npm test                # Run Vitest unit suite
npm run test:coverage   # Run unit tests with enforced ≥ 95% coverage gate
npm run lint            # ESLint (strict-type-checked + JSDoc + 40-line cap) & Prettier
npm run typecheck       # TypeScript strict + noUncheckedIndexedAccess
npm run e2e             # Playwright end-to-end journey + axe-core WCAG 2.2 AA checks
npm run check           # Full gate: lint + typecheck + coverage + build + e2e
```

Coverage thresholds (`vitest.config.ts`) enforce **≥ 95 %** statements, branches, functions and lines across `src/core/**/*.ts` and `src/lib/**/*.ts` (current core coverage: **> 99 % statements, > 97 % branches, 100 % functions & lines**). All Gemini calls are mocked in tests so the entire suite runs offline without an API key.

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
│   ├── mastermind.ts        # POST /api/mastermind — 3-workstream task breakdown
│   ├── workhorse.ts         # POST /api/workhorse  — draft or revise one deliverable
│   ├── critic.ts            # POST /api/critic     — Devil's Advocate AI warnings
│   └── health.ts            # GET  /api/health     — readiness probe
├── docs/
│   ├── ARCHITECTURE.md      # Request flow, revision loop, fallbacks & rule design
│   ├── DECISIONS.md         # Engineering trade-offs & edge-case choices
│   ├── PROMPTS.md           # Build-time team briefs & runtime Gemini prompts
│   └── SPEC.md              # Product specification & contract limits
├── src/
│   ├── config.ts            # Centralised constants, shares, minimums & limits
│   ├── main.ts              # App bootstrap
│   ├── styles.css           # Control-room theme, responsive & print styles
│   ├── core/
│   │   ├── types.ts         # Shared TypeScript contract across API, rules & UI
│   │   ├── dates.ts         # UTC-safe ISO date validation, math & formatting
│   │   ├── baseline.ts      # Deterministic offline planner for all 7 event types
│   │   ├── checks.ts        # 18 pure Devil's Advocate validation rules
│   │   ├── repair.ts        # Deterministic auto-repair guaranteeing zero errors
│   │   └── orchestrator.ts  # Parallel 3-agent crew loop & event emitter
│   ├── lib/
│   │   ├── gemini.ts        # Timeout-bounded JSON schema generation client
│   │   ├── http.ts          # Rate-limited, zod-validated POST handler factory
│   │   ├── prompts.ts       # Role system instructions & <user_input> builders
│   │   ├── sanitise.ts      # HTML/control stripping & prompt-injection guards
│   │   ├── schemas.ts       # Zod + Gemini response schemas
│   │   └── transport.ts     # Browser HTTP transport for runCrew
│   └── ui/                  # Vanilla DOM form, live Agent Room, results tabs & exports
└── tests/
    ├── unit/                # Offline Vitest unit tests (core, lib, api, ui)
    └── e2e/                 # Playwright user journey & axe-core accessibility specs
```

---

Built with Google Antigravity + Gemini.
