# Encore: three AI agents plan your event, and one of them is paid to doubt the other two

![tests](https://img.shields.io/badge/tests-347%20passing-111111)
![coverage](https://img.shields.io/badge/coverage-99.7%25-111111)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-1e3ab8)
![a11y](https://img.shields.io/badge/WCAG%202.2%20AA-0%20axe%20violations-111111)
![license](https://img.shields.io/badge/license-MIT-111111)

**Live app:** https://encore-event-crew.vercel.app (no login, no setup)

![Encore home page: the three agents, the red-pen annotation and the event form](docs/hero.png)

![Encore: the Agent room, where Devil's Advocate sends a draft back and Workhorse fixes it](docs/screenshot.png)

Most AI planners use one model that confidently hands you a budget that does not add up. **Encore runs a crew of three agents**: a **Mastermind** splits your event into work, a **Workhorse** drafts it, and a **Devil's Advocate** checks every rupee and every date and **sends the work back** until it is right. You watch the argument happen live.

**Rules decide, AI explains.** Totals, dates and minimums are enforced by tested TypeScript rules; Gemini writes the plan and the reasoning. The AI can make a review stricter, but it can never approve a plan that breaks a rule.

Built for **PromptWars × Syntax Squad** (Hack2skill), challenge **"Event manager AI"**, with **Google Antigravity** and **Gemini**.

### Try it in 10 seconds

1. Open the [live app](https://encore-event-crew.vercel.app).
2. Click **Try an example** (a 150-guest wedding, ₹6,00,000, 75 days out), then **Plan my event**.
3. Watch the **Agent room**: drafts get stamped **SENT BACK** with a reason, revised, then **APPROVED**.
4. Explore the **Schedule**, **Budget**, **Checklist** and **Review trail** tabs; download the plan as a calendar file or share it as a link.

---

## Contents

- [The problem](#the-problem)
- [How the crew works](#how-the-crew-works)
- [How Encore answers the brief](#how-encore-answers-the-brief)
- [Features](#features)
- [Rules decide, AI explains](#rules-decide-ai-explains)
- [Quality evidence](#quality-evidence)
- [Security](#security)
- [Accessibility](#accessibility)
- [Run it locally](#run-it-locally)
- [Project structure](#project-structure)
- [Documentation](#documentation)

---

## The problem

> Build an event manager AI: the user enters the **event type, date, budget and number of guests**. A **Mastermind** agent breaks down and assigns the task, a **Workhorse** agent completes each step, and a **Devil's Advocate** agent checks for mistakes and sends work back. Output: a **schedule, budget split and checklist**.

Event plans fail in quiet ways: a budget table that overshoots by ₹42,000, a milestone placed after the event, catering at ₹80 a head, no contingency at all. A single chat answer hides these mistakes. Encore makes catching them the product.

## How the crew works

```mermaid
flowchart TD
  U["You: event type, date, ₹ budget, guests, notes"] --> M["Mastermind<br/>/api/mastermind"]
  M -->|"3 briefs: schedule, budget, checklist"| P{{"3 workstreams in parallel"}}
  P --> W["Workhorse drafts<br/>/api/workhorse"]
  W --> R["Devil's Advocate: 18 deterministic rules<br/>src/core/checks.ts"]
  R -->|"rule error"| SB["SENT BACK with reasons"]
  R -->|"rules pass"| AI["AI critic<br/>/api/critic"]
  AI -->|"AI_BLOCKER"| SB
  AI -->|"no blocker"| OK["APPROVED"]
  SB -->|"round ≤ 2"| W
  SB -->|"still failing after round 2"| FX["Deterministic repair<br/>src/core/repair.ts"]
  OK --> OUT["Final plan + review trail"]
  FX --> OUT
```

| Agent                | Job                                                                                                    | Where                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| **Mastermind**       | Turns the four inputs into three concrete briefs with lead time and ₹ per guest worked out in code.    | `api/mastermind.ts`, `src/lib/prompts.ts`                   |
| **Workhorse**        | Drafts the schedule, budget split and checklist in parallel, and revises whatever is sent back.        | `api/workhorse.ts`, `src/core/orchestrator.ts`              |
| **Devil's Advocate** | Runs 18 rules, then an AI critic that can raise one blocking issue. Sends work back, at most 2 rounds. | `src/core/checks.ts`, `api/critic.ts`, `src/core/repair.ts` |

The loop is bounded (two revision rounds), parallel (`Promise.all` over the three workstreams), and never leaves you empty-handed: if Gemini is unavailable, a deterministic planner (`src/core/baseline.ts`) produces a complete plan offline and the UI says so.

## How Encore answers the brief

| Phrase in the brief                                  | Where it lives                                                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Event type, date, budget and number of guests        | `src/ui/form.ts`, `src/ui/form-validate.ts`, `src/lib/schemas.ts` (`EventInputSchema`), limits in `src/config.ts`                                   |
| **Mastermind** breaks down and assigns the task      | `api/mastermind.ts`, `src/lib/prompts.ts` (`buildMastermindPrompt`), offline: `src/core/baseline.ts` (`baselineMastermind`)                         |
| **Workhorse** completes each step                    | `api/workhorse.ts`, `src/core/orchestrator.ts` (`runCrew`, parallel workstreams)                                                                    |
| **Devil's Advocate** checks for mistakes, sends back | `src/core/checks.ts`, `src/core/check-rules-*.ts` (18 rules), `api/critic.ts` (`AI_BLOCKER`), `src/core/repair.ts`, `src/ui/agent-arguments.ts`     |
| **Schedule**                                         | `src/core/baseline.ts`, `src/core/check-rules-schedule.ts`, `src/ui/tab-schedule-budget.ts` (`buildSchedulePanel`), `src/ui/export.ts` (`buildIcs`) |
| **Budget split**                                     | `src/core/check-rules-budget.ts`, `src/core/repair-budget.ts`, `src/ui/tab-schedule-budget.ts` (`buildBudgetPanel`), `src/ui/insights.ts`           |
| **Checklist**                                        | `src/core/check-rules-checklist.ts`, `src/ui/tab-checklist-trail.ts` (`buildChecklistPanel`), `src/ui/insights.ts` (`classifyChecklistDue`)         |

## Features

| Feature                      | What you get                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Live Agent room**          | Three agent cards with live status, a running log, and a **Live send-backs & fixes** view pairing each rejection with its fix.               |
| **Red-pen review**           | `SENT BACK`, `APPROVED` and `REPAIRED BY RULES` stamps, with the exact reason ("Budget adds up to ₹6,42,000 — ₹42,000 over your ₹6,00,000"). |
| **Phase-grouped schedule**   | Planning, booking, final week and event day; automatically compressed for events less than 14 days away.                                     |
| **Exact-rupee budget**       | Category bars plus a table that always sums to your budget, with catering floors per guest and a ≥ 5% contingency.                           |
| **Checklist with countdown** | Tick-off tasks saved in your browser, with Overdue / Due today / Due in N days badges and a progress meter.                                  |
| **Review trail**             | Every rejection, revision round and rule repair, in order.                                                                                   |
| **Share and export**         | Copy a `#plan=` share link, copy as text, download an `.ics` calendar, or print a clean one-page plan.                                       |
| **Light and dark themes**    | Follows your system setting; a toggle remembers your choice.                                                                                 |
| **Works offline**            | No API key or network? A deterministic planner still returns a complete, rule-checked plan, clearly labelled.                                |

## Rules decide, AI explains

- **Deterministic truth (`src/core/`)**: UTC-only date maths (`dates.ts`), 18 declarative rules across budget, schedule, checklist and input (`check-rules-*.ts`), and a repair step (`repair.ts`, `repair-budget.ts`) that guarantees an error-free plan: integer rupees that sum exactly, catering and contingency floors when affordable, dates clamped between today and the event.
- **AI judgement (`api/`, `src/lib/`)**: Gemini (`gemini-flash-lite-latest`) tailors the briefs, milestone names, budget notes and practical blind-spot critiques to your event and notes.
- **The contract between them**: the AI critic can only add warnings or one `AI_BLOCKER`. It cannot waive a rule error. Design details: [docs/AGENTS-DESIGN.md](docs/AGENTS-DESIGN.md).

## Quality evidence

Every number here comes from `npm run check` on this repository.

| Check                                    | Result                                                                                                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and property tests                  | **347 passing** across 17 Vitest suites, including a matrix over all 7 event types, lead times and budgets                                            |
| Coverage (`api/`, `src/core`, `src/lib`) | **99.7% statements, 96.9% branches, 100% functions, 100% lines** (gate: ≥ 95%)                                                                        |
| End-to-end and accessibility             | Playwright journey + `@axe-core/playwright`: **0 violations** on the empty form, running Agent room, results, share link, 360 px mobile and 200% zoom |
| Static checks                            | TypeScript `strict` + `noUncheckedIndexedAccess`, ESLint `strictTypeChecked` with a 40-line function cap, Prettier                                    |
| CI                                       | GitHub Actions runs lint, typecheck, tests with coverage, build and the Playwright + axe suite on every push (`.github/workflows/ci.yml`)             |

**Efficiency.** The three workstreams run in parallel; the AI critic is skipped when the rules already reject a draft; responses are cached in a bounded LRU (`src/lib/cache.ts`); every Gemini call has a 10 s timeout and a deterministic fallback. Live runs against the deployed app (`scripts/live-run.ts`) finish in about 5–10 s, with one send-back round per workstream and an exact rupee total.

## Security

- **Secrets stay on the server**: `GEMINI_API_KEY` is read only in `api/` functions and never reaches the browser.
- **Strict validation**: every request and every model response is checked with `zod` strict schemas, with size caps (413) and JSON-only bodies (415).
- **Prompt-injection isolation**: user notes are sanitised and wrapped in `<user_input>` tags that the system prompt treats as data.
- **Safe rendering**: the UI uses `textContent` only; no `innerHTML`, no inline scripts or styles, enforced by a strict Content Security Policy (`vercel.json`).
- **Abuse limits**: per-IP rate limiting (429), bounded cache, request timeouts.

Threat model and reporting: [SECURITY.md](SECURITY.md).

## Accessibility

WCAG 2.2 AA, checked automatically in both themes: landmarks and a skip link, labelled fields with inline errors, keyboard tabs (arrow keys), `aria-live` agent updates, `aria-busy` while the crew works, focus moved to the results when they are ready, visible pen-red focus rings, contrast of at least 4.5:1, `prefers-reduced-motion` respected, usable at 360 px and 200% zoom. Details: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md).

## Run it locally

Requires Node.js 22 or later.

```bash
npm ci
cp .env.example .env.local   # add GEMINI_API_KEY, or leave it empty to run fully offline
npm run dev                  # http://localhost:5173
npm run check                # lint + typecheck + tests with coverage + build + e2e
```

Deploys to Vercel as-is: static Vite build plus the serverless functions in `api/`.

## Project structure

```text
api/                 Serverless endpoints: mastermind, workhorse, critic, health
src/
  config.ts          Every tunable constant (budget shares, minimums, limits)
  core/              Pure, tested logic: types, dates, rules, repair, baseline planner, orchestrator
  lib/               Gemini client, prompts, schemas, HTTP guards, cache, rate limit, transport
  ui/                Vanilla TypeScript DOM modules: hero, form, Agent room, results tabs, export, theme
  styles/            Design tokens, layout, components and the Sketchbook layer
tests/
  unit/              17 Vitest suites (core, properties, lib, security, API, UI helpers)
  e2e/               Playwright journey and axe accessibility checks
docs/                Architecture, agent design, prompts, decisions, testing, accessibility
scripts/             Live end-to-end runner against a deployed URL
```

## Documentation

| Document                                  | What is in it                                             |
| ----------------------------------------- | --------------------------------------------------------- |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md)   | Request flow, the parallel loop, fallbacks and caching    |
| [AGENTS-DESIGN.md](docs/AGENTS-DESIGN.md) | Agent roles, send-back protocol, all rule and issue codes |
| [PROMPTS.md](docs/PROMPTS.md)             | Runtime Gemini prompts and how the app itself was built   |
| [DECISIONS.md](docs/DECISIONS.md)         | Engineering trade-offs and edge cases                     |
| [TESTING.md](docs/TESTING.md)             | Test strategy and how to run each layer                   |
| [ACCESSIBILITY.md](docs/ACCESSIBILITY.md) | What we do for accessibility and how it is verified       |
| [SPEC.md](docs/SPEC.md)                   | Product specification and limits                          |

## Acknowledgements

Thanks to **Syntax Squad** and **Hack2skill** for hosting PromptWars. Built with **Google Antigravity** and **Gemini**. Licensed under [MIT](LICENSE).
