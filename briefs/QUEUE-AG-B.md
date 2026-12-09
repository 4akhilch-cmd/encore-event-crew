# [PW] QUEUE-AG-B — Frontend: the Agent room + results (this is what judges SEE)

Project: `C:\dev\promptwars-ss` (Vite + TypeScript strict, vanilla DOM, no framework, no CDN, strict CSP). HARD DEADLINE: **12:45 IST** for a working, polished UI. Commit after every task.

Read first: `docs/SPEC.md` (section 3 is your screen-by-screen journey), `AGENTS.md`, `src/core/types.ts` (shared contract — do NOT change it), `src/config.ts` (`APP`, `EVENT` limits), and the current `src/ui/app.ts`, `src/main.ts`, `src/styles.css`, `index.html` (template example you will replace).

## You own ONLY these files

`src/ui/**`, `src/main.ts`, `src/styles.css`, `index.html`, `public/**`, `tests/e2e/**`, `tests/demo/**`, `tests/unit/ui-*.test.ts`.
AG-A owns `api/**`, `src/lib/**`, `src/core/orchestrator.ts`. AG-C owns the other `src/core/*.ts`. Never edit their files. Commit only your own files (`git add <paths>`, never `git add -A`).

## How you get data

AG-A is writing `runCrew(input, transport, onEvent): Promise<FinalPlan>` in `src/core/orchestrator.ts` and `createHttpTransport()` in `src/lib/transport.ts`. Until they exist, build against the types with a local fake in `src/ui/fake-run.ts` (emits a realistic sequence of `AgentEvent`s with small delays, including ONE budget rejection: "Sent back the budget: adds up to ₹6,42,000 — ₹42,000 over." then a revise and approve, and returns a realistic `FinalPlan` for a 150-guest ₹6,00,000 wedding). When the real modules land (check with `git log` / file exists), switch `src/ui` to them and delete the fake (keep it only for tests if useful).

## Security / a11y rules (non-negotiable, the repo is auto-scored)

textContent only — never innerHTML/outerHTML/insertAdjacentHTML; no inline styles (`el.style.x =` is also blocked by CSP-ish review — use classes and CSS custom properties set via `style.setProperty` only if needed for bar widths), no inline handlers, no external fonts/scripts. WCAG 2.2 AA: every input labelled, visible focus ring, 4.5:1 contrast, keyboard-only flow, `prefers-reduced-motion` respected, works at 360 px. The agent log is an `aria-live="polite"` region; tabs use `role="tablist"`/`tab`/`tabpanel` with arrow-key support.

## Visual direction (no generic AI look)

Theme "control room at night": background deep midnight `#0B1020`, surfaces `#121A33`, text `#E8ECF5`, muted `#A9B3CC`, ONE accent electric lime `#C6F432` used almost nowhere (primary button, focus ring). Agent colours: Mastermind `#8AB4FF`, Workhorse `#7EE0B5`, Devil's Advocate `#FF6B6B`. NO cream/beige, NO orange/terracotta, NO purple gradients, NO emoji-icon tile grids, NO fake stat cards. System font stack, big confident headline (clamp 2.2–3.6rem), tight letter-spacing, generous spacing. Agent avatars are monogram badges (M / W / D) in the agent colour. A rejection in the log gets a red "SENT BACK" stamp and the issue list; approvals get a green "APPROVED" stamp; repairs get "REPAIRED BY RULES".

### Task 1 — Form + layout (`src/ui/form.ts`, `src/ui/dom.ts` helpers, `index.html`, `styles.css`)

Hero: headline "Plan the event. Let the agents argue about it." + one sentence. Form: event type `<select>`, date `<input type=date>` (min today, max +3y), budget ₹ (number, step 1000), guests (number), notes `<textarea>` (300 max, live counter). Client validation with clear inline error messages (`aria-describedby`), limits from `EVENT`. Buttons: "Plan my event" (primary) and "Try an example" (fills a wedding, 150 guests, ₹6,00,000, today+75 days).

### Task 2 — Agent room (`src/ui/agent-room.ts`)

Three agent cards across the top (stack on mobile) with live status text ("Thinking…", "Drafting budget (round 2)…", "Sent back 1 draft", "Done") and a subtle pulse while working (disabled under reduced motion). Below: the chronological log of `AgentEvent`s — avatar, agent name, workstream chip, message, stamp, and for `reject` the issue list. A progress line "Schedule ✓ · Budget ↻ round 2 · Checklist ✓". Plan button disabled while running; a "Cancel" is NOT needed.

### Task 3 — Results (`src/ui/results.ts`)

Tabs: **Schedule** (vertical timeline grouped by phase, dates via `formatDateLong` from `src/core/dates.ts` when available), **Budget** (horizontal bars, width via CSS custom property, plus a table with amount and % and a total row that equals the budget; ₹ formatted `en-IN`), **Checklist** (real checkboxes, progress "4 / 12 done", state saved in localStorage keyed by a hash of the input), **Review trail** (every reject/revise/repair with round numbers — this proves the Devil's Advocate works). Summary strip on top: event type, date, days to go, guests, budget, "Reviewed in N rounds", source badge ("Gemini" / "Offline rules").

### Task 4 — Export (`src/ui/export.ts`)

"Copy as text" (clipboard, with a polite status message), "Download calendar (.ics)" (schedule items as all-day VEVENTs, valid RFC 5545, Blob + object URL), "Print" (`window.print()` + a print stylesheet that hides the form and agent room).

### Task 5 — Tests

`tests/e2e/`: journey test (try example → plan → results tabs visible → checklist tick persists after reload) and axe check on the empty form AND on the results view (zero serious/critical). Unit tests for pure UI helpers (ics builder, text export, currency formatting) in `tests/unit/ui-*.test.ts`. Update `tests/demo/demo.spec.ts` to record this journey. Run `powershell -File C:\dev\hackathon-kit\scripts\check.ps1 -Path C:\dev\promptwars-ss` and fix your files.

## Finish

Write `briefs/DONE-AG-B.md`: tasks done, check summary, anything unfinished. Don't push, don't add dependencies, don't ask questions (note choices in `docs/DECISIONS.md` — append only). Stuck > 3 attempts → note and move on. A human will take over UI polishing around 13:20, so leave the code clean and readable.

Git note: if git says "dubious ownership", run `git config --global --add safe.directory C:/dev/promptwars-ss` once.
