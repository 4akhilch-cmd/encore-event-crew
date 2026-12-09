# [PW] QUEUE-AG-C — Rules engine (Devil's Advocate's brain) + docs

Project: `C:\dev\promptwars-ss` (Vite + TypeScript strict + Vercel + Gemini). HARD DEADLINE: **12:45 IST**. Task 1 is URGENT: another agent (AG-A) imports your functions — land Task 1 within ~20 minutes and commit it.

Read first: `docs/SPEC.md`, `AGENTS.md`, `src/core/types.ts` (shared contract — do NOT change it), `src/config.ts` (`BUDGET_SHARES`, `MIN_CATERING_PER_GUEST`, `EVENT` — use these constants, add new ones there only if needed, append-only).

## You own ONLY these files

`src/core/dates.ts`, `src/core/baseline.ts`, `src/core/checks.ts`, `src/core/repair.ts`, `tests/unit/core-dates.test.ts`, `tests/unit/core-baseline.test.ts`, `tests/unit/core-checks.test.ts`, `tests/unit/core-repair.test.ts`, `README.md`, `docs/PROMPTS.md`, `docs/ARCHITECTURE.md`, `briefs/LINKEDIN.md`, `docs/DECISIONS.md` (append only), and appending to `src/config.ts`.
AG-A owns `api/**`, `src/lib/**`, `src/core/orchestrator.ts`, `vite.config.ts`. AG-B owns `src/ui/**`, `src/main.ts`, `src/styles.css`, `index.html`, `public/**`, `tests/e2e/**`, `tests/demo/**`. Never edit their files. Commit only your own files (`git add <paths>`, never `git add -A`).

### Task 1 (URGENT, ~20 min) — `dates.ts` + `baseline.ts`

- `dates.ts` (UTC-safe, no Date-local bugs): `isIsoDate(s): boolean`, `addDays(iso, days): string`, `daysBetween(fromIso, toIso): number`, `clampDate(iso, minIso, maxIso): string`, `formatDateLong(iso): string` (e.g. "Sat, 21 Feb 2026", fixed `en-IN`, UTC).
- `baseline.ts`: `baselineMastermind(input): MastermindPlan` (3 tasks: schedule/budget/checklist, instructions mention the real numbers: days until event, ₹ per guest); `baselineArtifact(input, workstream): Artifact`:
  - schedule: 6–10 milestones placed at fractions of the lead time (e.g. 100%→planning kickoff today, 85% venue booking, 70% vendors, 50% invites, 25% confirmations, 7 days final headcount, 2 days final check, event day), phases correct, sorted, all within [today, eventDate]; event-specific titles per event type (wedding: "Book mehendi artist", conference: "Open speaker CFP"…); compress sensibly when the event is < 14 days away.
  - budget: `BUDGET_SHARES[eventType]`, integer rupees, the LAST line absorbs rounding so the sum equals the budget exactly, short notes ("₹933 per guest").
  - checklist: 10–14 event-type-specific items with due dates within [today, eventDate].
    Done when: tests prove sums are exact, dates in range, sorted, for every event type, for 1-day-away and 3-year-away events. Commit.

### Task 2 — `checks.ts` (the Devil's Advocate rules)

`checkArtifact(input, artifact): Issue[]`, `checkInput(input): Issue[]`, `hasErrors(issues): boolean`. Each rule is its own small exported pure function. Messages are specific and human, with numbers formatted `en-IN` ₹ (e.g. "Budget adds up to ₹6,42,000 — ₹42,000 over your ₹6,00,000."). Rules (code → severity):

- budget: `BUDGET_SUM_MISMATCH` (|sum − budget| > tolerance) error; `BUDGET_NEGATIVE` error; `BUDGET_EMPTY` error; `CATERING_TOO_LOW` (Catering ÷ guests < MIN_CATERING_PER_GUEST) error, message gives the per-guest number; `NO_CONTINGENCY` (< 5 %) error; `BUDGET_DUPLICATE_CATEGORY` warning.
- schedule: `SCHEDULE_AFTER_EVENT` error; `SCHEDULE_IN_PAST` error; `SCHEDULE_BAD_DATE` error; `SCHEDULE_UNORDERED` warning; `SCHEDULE_NO_EVENT_DAY` error (no item on the event date); `SCHEDULE_TOO_SHORT` (< EVENT.minScheduleItems) error.
- checklist: `CHECKLIST_DUE_AFTER_EVENT` error; `CHECKLIST_IN_PAST` error; `CHECKLIST_DUPLICATE` (case-insensitive) warning; `CHECKLIST_TOO_SHORT` (< EVENT.minChecklistItems) error.
- input: `SHORT_NOTICE` (< EVENT.shortNoticeDays) warning; `LOW_BUDGET_PER_GUEST` warning.
  Done when: every rule has a passing and a failing test.

### Task 3 — `repair.ts`

`repairArtifact(input, artifact): Artifact` — never throws, always returns something that passes every ERROR rule: budget → drop negatives, raise Catering to the minimum and Contingency to 5 % if affordable (else proportional), rescale the rest so the sum is exact (last line absorbs rounding); schedule → clamp dates, sort, de-duplicate, add the event-day item if missing, top up from baseline if too short; checklist → clamp, de-duplicate, top up from baseline. Test: `checkArtifact(input, repairArtifact(input, x))` has no errors for many broken inputs (write a small table of broken artifacts).

### Task 4 — Green check

`powershell -File C:\dev\hackathon-kit\scripts\check.ps1 -Path C:\dev\promptwars-ss -SkipE2E`. Fix only your files. Coverage ≥ 95 % on your files. Commit.

### Task 5 — Docs (judges read these)

- `README.md`: title "Encore — three AI agents plan your event", one-line pitch, `LIVE_URL_PLACEHOLDER` and `docs/screenshot.png` placeholders, the problem statement, how the three agents work (a mermaid diagram of the send-back loop), features, "Rules decide, AI explains", security, accessibility, testing (commands + coverage), tech stack, run locally (`npm ci`, `.env.local` with `GEMINI_API_KEY`, `npm run dev`), project structure, "Built with Google Antigravity + Gemini". Do NOT mention Claude anywhere.
- `docs/PROMPTS.md`: the prompts used to build it (copy the three `briefs/QUEUE-*.md` task texts, summarised) and the runtime agent prompts (read `src/lib/prompts.ts` once AG-A commits it, else describe them from SPEC).
- `docs/ARCHITECTURE.md`: request flow, the loop, fallbacks, why rules decide.
- `briefs/LINKEDIN.md`: a LinkedIn post (≤ 1,200 chars): hook line, what it does, the Devil's Advocate send-back moment, tech, live link + repo placeholders, tags "Syntax Squad" and "Hack2skill", hashtags #PromptWars #SyntaxSquad #VibeCoding #BuildWithAI #Hack2skill. No mention of Claude.

## Finish

Write `briefs/DONE-AG-C.md`: tasks done, check summary, anything unfinished. Don't push, don't add dependencies, don't ask questions (note choices in `docs/DECISIONS.md`). Stuck > 3 attempts → note and move on.

Git note: if git says "dubious ownership", run `git config --global --add safe.directory C:/dev/promptwars-ss` once.
