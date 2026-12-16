# Encore Architecture

Encore is a zero-framework TypeScript + Vite web app backed by Vercel serverless functions. Every number, date, probability, and rule verdict is computed deterministically in `src/core/`; Gemini only drafts and explains.

## Data flow

```mermaid
flowchart LR
  Form["Event Form & Tell the Crew (src/ui/form*.ts)"] --> Orch["Orchestrator (src/core/orchestrator.ts)"]
  Orch --> Transport["HTTP / Demo Transport (src/lib/transport.ts)"]
  Transport --> API["Vercel Functions (api/*.ts)"]
  API --> Gemini["Gemini Flash Lite (src/lib/gemini*.ts)"]
  Orch --> Rules["Deterministic Rules & Repair (src/core/checks*.ts, repair*.ts)"]
  Orch --> Room["Live Agent Room & Voices (src/ui/agent-room.ts, ag2/voices.ts)"]
  Orch --> Results["Results Cockpit & Grouped Tabs (src/ui/results*.ts)"]
  Results --> Registry["Tools Registry (src/ui/tools/index.ts)"]
```

## Tools registry (`src/ui/tools/`)

New Results tabs and full-page hash views plug in without modifying shared app files:

- **`src/ui/tools/types.ts`**: defines `ToolTab { key, label, build(plan) }` and `AppView { hashPrefix, render(payload, root) }`.
- **`src/ui/tools/ag1.ts`**: registers Judge view, Solo vs Trio, Budget risk, Edit budget, Date check, Permissions, and `#demo` view.
- **`src/ui/tools/ag3.ts`**: registers Weather odds, Plan B, Event day, WhatsApp kit, Vendors, Guests, and `#live=` / `#guest=` views.
- **`src/ui/tools/claude.ts`**: registers the 1080×1350 Canvas Poster tab (`src/ui/ag2/poster.ts`).
- **`src/ui/results-tabs.ts`**: groups all core + tool tabs into 4 labelled sections (`The plan`, `Proof`, `Risks`, `Make it happen`) with lazy panel construction on first activation and an error boundary per tab.

## Core modules (`src/core/`)

- **Engine:** `types.ts`, `orchestrator.ts`, `baseline.ts`, `checks.ts`, `check-rules-*.ts`, `repair.ts`, `dates.ts`.
- **Analytics & compliance (`src/core/ag1/`):** `health.ts` (0–100 score & `CODE`/`AI` ledger), `monte-carlo.ts` (seeded 1,000-run budget risk), `rebalance.ts` (locked largest-remainder rebalancing), `date-check.ts` (Indian holidays/monsoon), `permissions.ts`, `parse-brief.ts`, `what-if.ts`, `demo-fixture.ts`.
- **Data & event-day (`src/core/ag3/`):** `climate.ts` (10-year Open-Meteo statistics), `drills.ts`, `run-sheet.ts`, `qr.ts` (zero-dependency ISO 18004 QR encoder), `whatsapp.ts`, `vendors.ts`, `guests.ts`.

## Serverless API routes (`api/`)

All external network calls run server-side so browser CSP stays `connect-src 'self'`:

- `/api/mastermind`, `/api/workhorse`, `/api/critic`: crew agent endpoints for **Sutradhar** (planner), **Karigar** (builder), and **Mausi** (critic) — internally `mastermind` / `workhorse` / `devils-advocate` — with Zod schemas, rate limiting, and deterministic fallbacks.
- `/api/solo`: single-AI comparison for Solo vs Trio.
- `/api/crew-chat`: natural-language brief extraction and what-if explanation.
- `/api/climate`: Open-Meteo 10-year historical weather proxy (cached).
- `/api/vendors`: OpenStreetMap Nominatim venue/vendor search (1 req/s throttled, 24h cached).
- `/api/health`: liveness check.
