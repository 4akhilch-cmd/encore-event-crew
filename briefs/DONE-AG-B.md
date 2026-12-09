# DONE-AG-B — Frontend: Agent Room + Results

All 5 tasks in `briefs/QUEUE-AG-B.md` are complete and integrated with the live `runCrew` orchestrator (`src/core/orchestrator.ts`), HTTP transport (`src/lib/transport.ts`), and date helpers (`src/core/dates.ts`).

## Tasks completed

1. **Task 1 — Form + layout** (`index.html`, `public/favicon.svg`, `src/styles.css`, `src/ui/dom.ts`, `src/ui/format.ts`, `src/ui/form.ts`, `src/ui/app.ts`)
   - "Control room at night" theme (`#0B1020` background, `#121A33` surfaces, `#E8ECF5` text, `#A9B3CC` muted text, `#C6F432` accent, agent colours `#8AB4FF` / `#7EE0B5` / `#FF6B6B`), system font stack, zero external assets, `textContent`-only DOM rendering, zero inline styles/handlers.
   - Hero with headline `"Plan the event. Let the agents argue about it."` and one-sentence overview.
   - Accessible event form (`eventType`, `eventDate` clamped `[today, +3y]`, `budget` step 1000, `guests`, `notes` with live `0 / 300` counter), inline `aria-describedby` + `aria-invalid` validation against `EVENT` limits, `"Plan my event"` primary button, and `"Try an example"` button (150-guest wedding, ₹6,00,000, today + 75 days).
2. **Task 2 — Agent room** (`src/ui/agent-room.ts`)
   - Three agent status cards (Mastermind `M`, Workhorse `W`, Devil's Advocate `D`) with live status text and reduced-motion-safe working pulse.
   - Live workstream progress line (`Schedule · Budget · Checklist`).
   - Chronological `<div role="log" aria-live="polite"><ol>` event log with monogram badges, workstream/round chips, stamps (`SENT BACK`, `APPROVED`, `REPAIRED BY RULES`, `OFFLINE RULES`), and rejection issue lists.
3. **Task 3 — Results** (`src/ui/results.ts`, `src/ui/results-tabs.ts`)
   - Summary strip (event type, formatted date, days to go, guests, ₹ budget, `"Reviewed in N rounds"`, source badge).
   - Keyboard-accessible ARIA tabs (`role="tablist"` / `tab` / `tabpanel` with ArrowLeft / ArrowRight / Home / End): **Schedule** (grouped vertical timeline via `formatDateLong`), **Budget** (CSS custom property `--bar-pct` horizontal bars + exact-sum `en-IN` table), **Checklist** (real checkboxes with `"N / M done"` progress persisted in `localStorage` by input hash), and **Review trail** (every reject/revise/repair with rounds and issues).
4. **Task 4 — Export** (`src/ui/export.ts`, `src/styles.css`)
   - `"Copy as text"` (clipboard with polite status region), `"Download calendar (.ics)"` (valid RFC 5545 all-day `VEVENT`s via Blob + object URL), and `"Print"` (`window.print()` + `@media print` stylesheet hiding form, agent room, and toolbar chrome).
   - Switched `src/ui/app.ts` to real `runCrew` + `createHttpTransport()` and removed temporary `src/ui/fake-run.ts`.
5. **Task 5 — Tests** (`tests/unit/ui-helpers.test.ts`, `tests/e2e/a11y.spec.ts`, `tests/demo/demo.spec.ts`)
   - Unit tests for currency formatting (`en-IN`), date utilities, input hashing, RFC 5545 `.ics` builder, plain-text export, and form validation.
   - Playwright E2E + WCAG 2.2 AA axe tests across **desktop** and **360 px mobile**: empty form axe + overflow check, full journey (`Try an example` → `Plan my event` → real Devil's Advocate `SENT BACK` + `APPROVED` → keyboard tab switch → checklist tick persists after reload → results view axe + overflow check).
   - Updated `tests/demo/demo.spec.ts` walkthrough for judges.

## Check summary (`check.ps1`)

- **ESLint**: 0 errors across the repo.
- **Prettier**: 0 warnings in AG-B's files (4 warnings remain in files owned by other agents / starter docs: `briefs/DONE-AG-A.md`, `briefs/QUEUE-AG-A2.md`, `CLAUDE.md`, `src/lib/prompts.ts`).
- **Typecheck**: PASS.
- **Unit + Coverage**: PASS — 14 test files, 159 tests passed (statements 99.68%, branches 97.12%, functions 100%, lines 100%).
- **Build**: PASS (`dist/` built cleanly).
- **E2E + Axe**: PASS — 4/4 tests passed on desktop and 360 px mobile, zero serious/critical WCAG 2.2 AA violations, zero horizontal overflow.

## Unfinished / Handoff notes

- Nothing unfinished for AG-B. Ready for human UI polish at 13:20 IST.
