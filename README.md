# Encore — Plan the event. Let the agents argue about it.

![Encore Sketchbook Hero](docs/screens/hero.webp)

**Three AI agents build your schedule, exact-sum rupee budget, and checklist — and a red-pen Devil's Advocate rejects bad drafts before you ever see them.**

- **Live app:** https://encore-event-crew.vercel.app
- **Try the 12-second demo (no API key needed):** https://encore-event-crew.vercel.app/#demo

---

## Why it's different

1. **Three agents actually argue in public** — Mastermind assigns, Workhorse drafts in parallel, and Devil's Advocate circles mistakes in red pen (`SENT BACK`) until every rupee and date passes deterministic rules.
   ![Agent room mid-argument](docs/screens/agent-room.webp)
2. **Plan cockpit first, 17+ tools organized cleanly** — After every run, a Sketchbook KPI dashboard shows Plan Health, Monte Carlo budget odds, rain risk, holiday clashes, permits due, countdown, plates, vendor quotes, and a conic-gradient budget donut.
   ![Plan cockpit](docs/screens/cockpit.webp)
3. **Judge view & Solo vs Trio knockout** — Inspect the 0–100 health score formula, `CODE` vs `AI` objection badges, and run the exact same brief through a single AI to see what the crew caught.
   ![Judge view](docs/screens/judge.webp)
4. **1,000-run Monte Carlo budget risk** — Seeded mulberry32 simulation estimates `P(within budget)` and P90 bad-day cost with category overrun tips.
   ![Budget risk simulator](docs/screens/budget-risk.webp)
5. **Lock & rebalance to the exact rupee** — Lock fixed categories, drag sliders, and watch unlocked lines rebalance to the exact rupee with instant rule checks and 20-step Undo/Redo.
   ![Edit budget](docs/screens/edit-budget.webp)
6. **Ready to ship: WhatsApp kits, Event-day live mode, Guest QR pass & 1080×1350 Poster** — Export `.ics` calendars, Hinglish/English WhatsApp invites, scannable offline Guest QR passes, and Sketchbook event posters right from `<canvas>`.
   ![Poster generator](docs/screens/poster.webp)

---

## All Results tabs (grouped like the UI)

| Group              | Tabs                                                               | What they do                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The plan**       | Schedule · Budget · Checklist                                      | Phase-divided timeline, exact-sum rupee ledger with highlighter bars, persistent due-date checklist                                                                         |
| **Proof**          | Judge view · Solo vs Trio · Review trail                           | 0–100 health score & `CODE`/`AI` ledger, single-AI knockout comparison, full send-back history                                                                              |
| **Risks**          | Weather odds · Plan B · Budget risk · Date check · Permissions     | 10-year Open-Meteo rainfall, emergency drills, 1,000-run Monte Carlo, Indian holiday/monsoon clashes, local permit lead times                                               |
| **Make it happen** | Edit budget · Vendors · Guests · WhatsApp kit · Event day · Poster | Lock & rebalance, OpenStreetMap vendor finder + quote tracker, RSVP & +5% plate buffer, Hinglish/English kits, `#live=` run-sheet + `#guest=` QR pass, 1080×1350 PNG poster |

---

## How the crew argues

```mermaid
sequenceDiagram
  participant U as You
  participant M as Mastermind (Blue ink)
  participant W as Workhorse (Pencil)
  participant D as Devil's Advocate (Red pen)
  participant R as Rules Engine (src/core)

  U->>M: Event type, date, budget (₹), guests, city, venue
  M->>W: Assign 3 parallel briefs (Schedule, Budget, Checklist)
  W->>D: Submit Draft 1
  D->>R: Run deterministic rupee, date & contingency rules
  R-->>D: Flag ₹42,000 cap overrun [CODE]
  D-->>W: SENT BACK with red-pen issues
  W->>D: Submit Draft 2 (trimmed to exact cap)
  D->>R: Re-verify all rules
  R-->>D: 0 errors
  D-->>U: ✓ APPROVED + Plan Cockpit
```

---

## Honest by design

- **Rules decide, AI explains:** Every rupee sum, per-guest rate, contingency floor (>= 5%), date order, Monte Carlo probability, and health score is computed in pure TypeScript under `src/core/`.
- **`CODE` vs `AI` badges:** In the Judge view, every Devil's Advocate objection is tagged `CODE` (deterministic rule) or `AI` (model critique).
- **Solo vs Trio proof:** Run the same brief through a single AI prompt and score both outputs with the identical rule engine.
- **Zero-key offline fallback:** Every feature works cleanly without a Gemini API key or when offline.

---

## Real data

- **Weather odds:** 10 years of historical daily rainfall and temperature around your exact date (±3 days) from the [Open-Meteo Archive API](https://open-meteo.com/) (fetched server-side via `/api/climate`).
- **Nearby vendors:** Real local caterers, banquet halls, decorators, photographers, and DJs from [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) (throttled and cached server-side via `/api/vendors`).

---

## Tech stack & running locally

- **Stack:** Vite 8, strict TypeScript (`noUncheckedIndexedAccess`), vanilla DOM (`el()` / `textContent` only — no React), Vercel serverless functions (`api/`), `@google/genai` (`gemini-flash-lite-latest`), `zod`.
- **Run locally:**
  ```bash
  npm install
  npm run dev
  ```
- **Quality gates:**
  - `npm run typecheck` (`tsc --noEmit`): 0 errors
  - `npm run lint` (`eslint` + `prettier`): 0 errors
  - `npx jscpd src/styles src/ui --min-lines 5`: 0 clones (0.00%)
  - `npm run test:coverage` (Vitest v8): >= 95% statements/branches/functions/lines on `src/core` & `src/lib`; 97%+ statements on `src/ui/ag2`
  - `npm run e2e` (Playwright + `@axe-core/playwright`): 10/10 passing across desktop and 360px mobile with 0 WCAG 2.2 AA violations

---

## Accessibility, Security & Credits

- **Accessibility (WCAG 2.2 AA):** >= 4.5:1 contrast verified in both Sketchbook Light and Notebook-at-Night Dark themes, full keyboard ARIA tablist, `aria-live="polite"` status updates, 44px touch targets, 360px mobile zero-overflow, and full `prefers-reduced-motion` support.
- **Security (strict CSP):** `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'`. Zero `innerHTML`, zero inline styles, zero third-party CDNs, self-hosted OFL fonts (`Inter Tight`, `IBM Plex Mono`, `Kalam`).
- **Credits:** Historical weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Map & vendor place data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

---

## Team

- **Akhil** ([@4akhilch-cmd](https://github.com/4akhilch-cmd))
- **TEAMMATE_NAME** ([@TEAMMATE_GITHUB](https://github.com/TEAMMATE_GITHUB))

_Built with Google Antigravity._
