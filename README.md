# Encore — Plan the event. Let the agents argue about it.

**Three AI agents build your schedule, exact-sum rupee budget, and checklist — while deterministic code rules and a red-pen Devil's Advocate catch every overrun before you see it.**

![Encore Sketchbook hero showing the split headline and live 3-agent budget argument vignette](docs/screens/hero.webp)

[**Watch the crew argue (12 s, no key)**](https://encore-event-crew.vercel.app/#demo) · [**Skip straight to the proof**](https://encore-event-crew.vercel.app/#demo=judge) · [**Plan your own event**](https://encore-event-crew.vercel.app) · [**Demo video**](YOUTUBE_LINK)

---

## Contents

1. [Try it in 30 seconds](#1-try-it-in-30-seconds)
2. [The problem & what Encore does](#2-the-problem--what-encore-does)
3. [Meet the crew](#3-meet-the-crew)
4. [Proof it works](#4-proof-it-works)
5. [Feature tour (18 tabs in 4 groups)](#5-feature-tour-18-tabs-in-4-groups)
6. [Real data, no keys needed](#6-real-data-no-keys-needed)
7. [Architecture](#7-architecture)
8. [Key prompts](#8-key-prompts)
9. [Assumptions, limitations & next steps](#9-assumptions-limitations--next-steps)
10. [Run locally & tests](#10-run-locally--tests)
11. [Team & roles](#11-team--roles)

---

## 1. Try it in 30 seconds

1. Open [**the 12-second live demo**](https://encore-event-crew.vercel.app/#demo) (no sign-up, no API key) — or jump directly to [**#demo=judge**](https://encore-event-crew.vercel.app/#demo=judge) to land on the audit ledger automatically.
2. Watch Devil's Advocate stamp `SENT BACK` in red pen when Workhorse's first budget draft exceeds the ₹6,00,000 cap, then watch Workhorse fix it to the exact rupee.
3. Click any tile in the **Plan cockpit** (Plan Health, Monte Carlo Budget odds, Rain odds, Date clashes, Permissions) or open **Solo vs Trio** to see what a single AI prompt misses.

---

## 2. The problem & what Encore does

Indian events rarely fail on ideas — they fail on hidden math and last-minute surprises.
Budgets quietly blow past the cap, dates collide with festivals or exam weeks, sudden rain wrecks outdoor nights, and vendor/guest coordination fragments across WhatsApp threads.
Single-prompt AI planners make this worse by hallucinating totals that don't add up and timelines scheduled after the event.
Encore replaces the single prompt with an adversarial three-agent crew backed by a deterministic rules engine in code.
You get a verified schedule, an exact-sum rupee ledger, real weather and vendor data, and ready-to-send WhatsApp, QR, and poster kits in one Sketchbook workspace.

---

## 3. Meet the crew

- **Mastermind (Blue ink):** Breaks your brief into three parallel workstreams — schedule, budget, and checklist — tailored to guest count, budget per guest, and lead time.
- **Workhorse (Pencil):** Drafts all three deliverables in parallel and revises any draft sent back with red-pen feedback.
- **Devil's Advocate (Red pen):** Audits every draft against deterministic rules and an AI critique, stamping bad work `SENT BACK` until it passes.

**Who wins an argument?** **Code rules always beat the model.** Every rupee total, per-guest catering floor, 5% contingency reserve, and date bound is enforced in `src/core/` — if the model still drifts on the final round, the deterministic repair engine fixes the numbers automatically and stamps `REPAIRED BY RULES`.

---

## 4. Proof it works

- **Judge view (Before → After):** Every plan receives a 0–100 health score computed in code (`src/core/ag1/health.ts`) comparing Draft 1 against the final verified plan, with `CODE` vs `AI` badges on every objection.
- **Solo vs Trio knockout:** Click **Solo vs Trio** to run the exact same brief through a single AI prompt and score both outputs with the identical rule engine — seeing side-by-side what the crew caught.
- **Verified test & accessibility suite (run today):**
  - **Unit & property tests (`npx vitest run --coverage`):** **45 test files, 504 tests passed** (`99.91%` lines · `99.42%` statements · `99.29%` functions · `95.15%` branches across `src/core`, `src/lib`, and `api/`).
  - **AG2 UI modules (`src/ui/ag2/`):** **94.96% statements / 96.04% lines** verified with DOM unit tests.
  - **Playwright E2E + axe-core WCAG 2.2 AA (`npx playwright test`):** 0 console errors, 0 WCAG 2.2 AA violations, and 0 px horizontal overflow at `360px`, `640×360` (200% zoom), `768px`, and `1440px`.
  - **Duplicate code gate (`npx jscpd src/styles src/ui --min-lines 5`):** **0 clones (0.00%)**.

![Judge view showing the red-pen Plan Health score, CODE vs AI objection ledger, and Before to After workstream cards](docs/screens/judge.webp)

---

## 5. Feature tour (18 tabs in 4 groups)

After every run, the **Plan cockpit** puts 8 live KPI tiles and a conic-gradient budget donut above 18 tabs organized into 4 groups:

| Group              | Tabs                                                                          | What you can do                                                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The plan**       | Schedule · Budget · Checklist                                                 | Phase-divided timeline, exact-sum rupee ledger with highlighter bars, persistent due-date checklist                                                                                 |
| **Proof**          | Judge view · Solo vs Trio · Review trail                                      | 0–100 health score & `CODE`/`AI` ledger, single-AI knockout comparison, chronological send-back trail                                                                               |
| **Risks**          | Weather odds · Plan B · Budget risk · Date check · Permissions                | 10-year Open-Meteo rainfall + AQI + sunset, emergency drills, 1,000-run Monte Carlo, Indian holiday/monsoon clashes, city permit lead times                                         |
| **Make it happen** | Edit budget · Vendors · Guests · WhatsApp kit · Event day · Poster · My plans | Lock & rebalance sliders, OpenStreetMap vendors & quotes, RSVP & +5% plate buffer, Hinglish/English kits, `#live=` run-sheet + `#guest=` QR pass, 1080×1350 PNG poster, saved plans |

| **The plan (Cockpit)**                                                               | **Proof (Judge view)**                                                  |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| ![Plan cockpit KPI tiles and conic-gradient budget donut](docs/screens/cockpit.webp) | ![Solo vs Trio side-by-side knockout scorecard](docs/screens/solo.webp) |

| **Risks (Budget risk simulator)**                                                                      | **Make it happen (1080×1350 Poster)**                                                               |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| ![Monte Carlo 1,000-run budget risk histogram and P90 bad-day estimate](docs/screens/budget-risk.webp) | ![Sketchbook 1080x1350 canvas event poster generator with theme switcher](docs/screens/poster.webp) |

---

## 6. Real data, no keys needed

All external API calls are proxied server-side through `api/` so browser CSP remains strict (`connect-src 'self'`):

- **Open-Meteo (Weather odds):** 10-year historical daily rainfall and temperature (±3 days around your date), near-term forecast, Indian AQI, and sunset times via `/api/climate` (CC BY 4.0).
- **OpenStreetMap Nominatim (Vendors):** Real nearby caterers, banquet halls, decorators, photographers, and DJs via `/api/vendors` (1 req/s throttled, 24 h cached; © OpenStreetMap contributors).
- **Indian market-rate benchmarks:** Sourced per-guest and category cost ranges in [src/core/ag1/market-rates.ts](src/core/ag1/market-rates.ts).

---

## 7. Architecture

```mermaid
flowchart LR
  Browser["Browser UI (Vanilla TS + Sketchbook CSS)"] --> API["Vercel Serverless Functions (api/*.ts)"]
  API --> Gemini["Gemini Flash Lite (src/lib/gemini*.ts)"]
  API --> Ext["Open-Meteo & OpenStreetMap"]
  Browser --> Core["Deterministic Rules & Repair (src/core/**)"]
  Browser --> Registry["Plug-in Tool Registry (src/ui/tools/)"]
  Registry --> Tabs["18 Grouped Results Tabs & Hash Views (#demo, #live, #guest)"]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module boundaries, API routes, and data flow.

---

## 8. Key prompts

Verbatim system instructions from [src/lib/prompts.ts](src/lib/prompts.ts) (all user notes are wrapped in `<user_input>` delimiters; see [docs/PROMPTS.md](docs/PROMPTS.md) for the full prompt builders and schemas):

- **Mastermind (`MASTERMIND_PROMPT`):**
  > You are Mastermind, the lead planner of a three-agent event crew (Mastermind, Workhorse, Devil's Advocate). Break the event into exactly 3 workstream tasks: schedule, budget, and checklist. Give concrete, event-specific instructions referencing the provided event type, guest count, days until the event, and budget per guest. Keep every string concise (under 150 characters) and plain text only.
- **Workhorse (`WORKHORSE_PROMPT`):**
  > You are Workhorse, the execution specialist of a three-agent event crew. Complete ONE assigned workstream task using the exact numbers provided. Every date must be a valid YYYY-MM-DD date between today and the event date inclusive. For budget tasks, category amounts must be whole rupees adding up to the exact total budget. On revisions, fix every single Devil's Advocate issue while keeping valid work intact. Keep every string concise (under 150 characters) and plain text only.
- **Devil's Advocate (`DEVILS_ADVOCATE_PROMPT`):**
  > You are Devil's Advocate, the sceptical reviewer of a three-agent event crew. Be strict and specific on a FIRST draft: spot concrete, fixable gaps a real planner would reject (e.g. missing rain/weather backup for an outdoor event, no vendor confirmation step, no accessibility or dietary check for large guest counts, budget missing a key category for the event type, or an overloaded final week). Return up to 3 short, specific, actionable issues. Set blocking=true for at most ONE issue when there is a real, concrete gap that Workhorse should revise before approval; set blocking=false for advisory watch-outs. Never praise. Never invent numbers. Keep every message concise (under 140 characters) and plain text only.

---

## 9. Assumptions, limitations & next steps

- **Assumptions:** Budgets are whole Indian rupees (`₹`); dates use local ISO `YYYY-MM-DD`; weather history uses a ±3 day seasonal window over the past 10 years.
- **Limitations:**
  - Free-tier Gemini API rate limits can throttle concurrent live runs (Encore automatically falls back to deterministic offline rules when rate-limited or offline).
  - OpenStreetMap vendor coverage is strong in metros and Tier-1 cities, but thinner in smaller towns.
  - Market rates are sourced reference ranges, not binding vendor quotes — use the Quote Tracker in **Vendors** to replace estimates with real quotes.
  - No sign-up or cloud database: saved plans, checklists, RSVPs, and quotes live in this browser's `localStorage` (export via `#plan=` share link, `.ics`, or JSON).
- **Next steps:** Optional encrypted cloud sync for multi-device family planning, regional language WhatsApp templates beyond English/Hinglish, and live vendor availability links.

---

## 10. Run locally & tests

```bash
npm install
npm run dev              # Start Vite dev server (works offline without an API key)
npm run typecheck        # tsc --noEmit
npm run lint             # ESLint + Prettier check
npm run test:coverage    # Vitest unit & property tests with v8 coverage gates
npm run e2e              # Playwright + axe-core WCAG 2.2 AA suite
npm run build            # Production Vite bundle
```

---

## 11. Team & roles

- **Akhil** ([@4akhilch-cmd](https://github.com/4akhilch-cmd)) — Architecture, rules engine, AI orchestration & design lead
- **TEAMMATE_NAME** ([@TEAMMATE_GITHUB](https://github.com/TEAMMATE_GITHUB)) — Co-builder

_Built with Google Antigravity._
