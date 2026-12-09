# Encore — Strict Evaluator Audit (`EVAL.md`)

**Auditor:** EVALUATOR (Round 2 baseline audit, 12:25 IST)
**Repo:** `C:\dev\promptwars-ss` (4akhilch-cmd/encore-event-crew)
**Methodology:** Full static audit of `api/`, `src/`, `tests/`, `docs/`, `README.md`, configs, and live test/coverage output (`14` unit files, `162` tests; `99.68%` stmts / `97.36%` branches on `src/core` + `src/lib` + `api`).

---

## 1. Scores (0–100)

| Criterion                       |  Score | One-line justification                                                                                                                                                                                           |
| ------------------------------- | -----: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Code Quality**                | **84** | Seven production files exceed 200 lines, 15 functions exceed 30 lines (including an in-progress 69-line UI function), and `INR_FORMATTER`/date math/API boilerplate/magic numbers are duplicated across modules. |
| **Security**                    | **90** | Strong CSP, headers, zod strict schemas, `<user_input>` isolation, and `textContent`-only DOM, but lacks `415` Content-Type enforcement and explicit injection/HTML-sanitisation regression tests.               |
| **Efficiency**                  | **86** | Workstreams run in parallel with caching and a 10 s timeout, but `reviewRound` still calls the AI critic even when deterministic rules already force a send-back.                                                |
| **Testing**                     | **88** | `src/core` + `src/lib` + `api` hit 99.68% statement coverage, yet `src/ui/**` is excluded from coverage, property/edge-case matrix tests are absent, and `a11y.spec.ts` ignores moderate/minor axe violations.   |
| **Accessibility**               | **88** | Solid landmarks, labels, keyboard tabs, and ≥ 5.70:1 contrast tokens, but missing `aria-busy` on the running Agent Room, focus handoff to results, and running-state axe coverage.                               |
| **Problem Statement Alignment** | **90** | All 4 inputs, 3 agents, 3 outputs, and send-back loop exist in code, but `README.md` lacks a brief-to-code mapping table and `docs/PROMPTS.md` / `docs/ARCHITECTURE.md` are stale on `AI_BLOCKER`.               |

**Predicted Overall:** **87.7 / 100**

---

## 2. Measured Inventory (Baseline + Current Working Tree)

### Top 10 Longest `.ts` Files (lines)

1. `src/core/baseline.ts` — **443**
2. `tests/unit/api-agents.test.ts` — **429**
3. `src/core/checks.ts` — **395**
4. `tests/unit/lib-gemini.test.ts` — **377**
5. `src/core/orchestrator.ts` — **343**
6. `tests/unit/core-checks.test.ts` — **311**
7. `src/core/repair.ts` — **288**
8. `src/ui/results-tabs.ts` — **280**
9. `src/lib/schemas.ts` — **261** (was 345 at HEAD)
10. `src/ui/agent-room.ts` — **259**

_(Note: `src/lib/gemini.ts` was 350 lines and `src/ui/form.ts` was 414 lines at HEAD; both are mid-split in the working tree.)_

### Top 10 Longest Production Functions (`api/` + `src/`)

1. `src/ui/form-fields.ts:132-200` (`buildFormElements`) — **69 lines** _(exceeds ESLint 40-line cap!)_
2. `src/core/orchestrator.ts:205-244` (`reviewRound`) — **40 lines**
3. `src/ui/results.ts:119-157` (`buildTabSet`) — **39 lines**
4. `src/ui/agent-room.ts:221-258` (`createAgentRoom`) — **38 lines**
5. `src/core/repair.ts:132-168` (`repairBudget`) — **37 lines**
6. `src/ui/form-validate.ts:60-96` (`collectErrors`) — **37 lines**
7. `src/ui/results-tabs.ts:95-131` (`buildBudgetTable`) — **37 lines**
8. `src/ui/form.ts:56-91` (`createEventForm`) — **36 lines**
9. `src/ui/results.ts:82-117` (`buildTabPair`) — **36 lines**
10. `src/ui/agent-room.ts:184-218` (`buildRoomShell`) — **35 lines**

---

## 3. Drawbacks (Sorted by Points Gained per Minute of Work)

### High Severity

1. **[High | AG-A] `src/core/orchestrator.ts:212-215` — Wasted AI critic call when rules already fail**
   - **Problem:** `reviewRound` runs `checkArtifact(input, draft)` and unconditionally awaits `safeCritic(input, draft, allowBlocker, ctx)` even when `checkArtifact` already returned `'error'` issues that force a send-back.
   - **Fix:** Check `const ruleIssues = checkArtifact(input, draft);` first. If `hasErrors(ruleIssues)` is true, skip `safeCritic` and immediately emit `reject` + call `safeWorkhorse` (saving a Gemini call and ~1–3 s latency per rule-rejected round). Add a unit test in `tests/unit/core-orchestrator.test.ts` proving `transport.critic` is not called when `checkArtifact` fails.

2. **[High | AG-B] `src/ui/form-fields.ts:132-200` — 69-line function breaks ESLint 40-line cap**
   - **Problem:** `buildFormElements` in the working tree is 69 lines, which will fail `npm run lint` (`max-lines-per-function: 40`).
   - **Fix:** Extract `buildCoreFields` and `mapFormFields` helpers so every function in `src/ui/form-fields.ts` is ≤ 30 lines.

3. **[High | AG-C] `README.md:14-68` — Missing explicit brief-to-code mapping table & evaluation evidence**
   - **Problem:** The AI judge scores Problem Statement Alignment by reading `README.md` and `docs/`. Currently `README.md` describes features in prose without a direct table mapping every phrase of the prompt ("event type, date, budget, guests", "Mastermind", "Workhorse", "Devil's Advocate", "schedule, budget split, checklist") to exact file/function symbols, and lacks a consolidated "Evaluation evidence" section.
   - **Fix:** Add a top-level **"How Encore answers the brief"** table in `README.md` mapping every phrase to verified file/function paths, plus an **"Evaluation evidence"** section citing exact test counts, coverage %, axe results, security controls, and live-run timings from `briefs/DONE-AG-A3.md`.

4. **[High | AG-C] `docs/PROMPTS.md:73-75` & `docs/ARCHITECTURE.md:33` — Stale docs contradict `api/critic.ts`**
   - **Problem:** Both files claim `/api/critic` returns warning-only `AI_REVIEW` issues ("coerced in server code to `{ code: 'AI_REVIEW', severity: 'warning' }`"), whereas `api/critic.ts:46-66` now emits `AI_BLOCKER` (`severity: 'error'`) on `blocking: true`.
   - **Fix:** Update `docs/PROMPTS.md:69-75` and `docs/ARCHITECTURE.md:33` to document `AI_BLOCKER` + `AI_REVIEW`, and create `docs/AGENTS-DESIGN.md` detailing the three prompts, send-back protocol, issue codes, and "rules decide, AI explains".

5. **[High | AG-A] `src/core/orchestrator.ts:1-342` — File > 200 lines & `reviewRound` = 40 lines**
   - **Problem:** `src/core/orchestrator.ts` is 343 lines (well over 200), and `reviewRound`, `assemblePlan`, and `runCrew` exceed 30 lines.
   - **Fix:** Split formatting/fallback helpers (`orchestrator-helpers.ts` or keep under 200 lines) and extract `emitRejectAndRevise` from `reviewRound` so all functions are ≤ 30 lines.

6. **[High | AG-C] `src/core/baseline.ts`, `src/core/checks.ts`, `src/core/repair.ts` — All > 200 lines + duplicated helpers**
   - **Problem:** `baseline.ts` (443 lines), `checks.ts` (395 lines), and `repair.ts` (288 lines) all exceed 200 lines; `repairBudget` (37 lines) and `repairChecklist` (34 lines) exceed 30 lines; `INR_FORMATTER`/`formatInr` is duplicated in all three files (`baseline.ts:20,336`, `checks.ts:11,15`, `repair.ts:21,89`), `normaliseKey` in `checks.ts:20` & `repair.ts:38`, and `PERCENT_SCALE` in `baseline.ts:23` & `checks.ts:12`.
   - **Fix:** Extract shared `formatInr` / `normaliseKey` helper (e.g. `src/core/format.ts` or `baseline-data.ts` for the 7-event data table), convert `checkArtifact` in `checks.ts` to a clean rule-table pattern, and split `repairBudget` / `repairChecklist` so every file is ≤ 200 lines and every function ≤ 30 lines.

7. **[High | AG-B] `src/ui/agent-room.ts:221-258` & `src/ui/app.ts:44-58` — Missing `aria-busy` and post-run focus management**
   - **Problem:** `agent-room` does not set `aria-busy="true"` while agents are running (`reset()` / `finish()`), and `app.ts` does not move focus to `#results-heading` (`tabindex="-1"`) when `resultsView.show` completes.
   - **Fix:** Toggle `section.setAttribute('aria-busy', 'true')` in `agentRoom.reset()` and `'false'` in `finish()`; give `#results-heading` `tabindex="-1"` and call `.focus()` in `resultsView.show()`.

8. **[High | AG-B] `tests/e2e/a11y.spec.ts:40-52` — Axe ignores `moderate`/`minor` violations & skips running state**
   - **Problem:** `assertAccessibleAndNoOverflow` filters `results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')`, hiding moderate/minor WCAG issues. It also never runs axe during the active/running Agent Room state or explicitly tests `360px` / 200% zoom assertions.
   - **Fix:** Assert `results.violations` is `[]` (zero violations of ANY severity) across form, running Agent Room, and results states.

### Medium Severity

9. **[Med | AG-A] `api/mastermind.ts`, `api/workhorse.ts`, `api/critic.ts` — Duplicated handler boilerplate & stale JSDoc**
   - **Problem:** All 3 files duplicate `config = { maxDuration: 30 }`, `HandlerDeps`, `getClient`, `now`, `fallback(...)`, and `createPostHandler` wiring. `api/critic.ts:3-4` JSDoc still says "warning-only".
   - **Fix:** Extract a shared `createAgentPostHandler` factory (in `src/lib/agent-utils.ts` or `src/lib/http.ts`) and fix `api/critic.ts:3-4` JSDoc.

10. **[Med | AG-A] `src/lib/http.ts:139-201` — Missing `415 Unsupported Media Type` & redundant JSON round-trip**
    - **Problem:** `createPostHandler` does not reject non-JSON `Content-Type` headers with `415`, and `readRawBody` (`http.ts:102`) calls `JSON.stringify(req.body)` only for `parseValidatedBody` (`http.ts:158`) to `JSON.parse(raw)` it again.
    - **Fix:** Check `content-type` header for `application/json` when present (returning `415` otherwise) and add unit tests for `415` and `413` in `tests/unit/lib-http.test.ts`.

11. **[Med | AG-A] `tests/unit/api-agents.test.ts` & `lib-prompts.test.ts` — Missing prompt-injection & HTML-output sanitisation tests**
    - **Problem:** No end-to-end handler test proves that a prompt-injection payload in `input.notes` stays inside `<user_input>` and cannot alter output schema, nor that HTML/script tags in Gemini output are stripped before returning.
    - **Fix:** Add explicit security tests in `tests/unit/api-agents.test.ts` for injection in `notes` and `<script>`/`<b>` stripping in model responses.

12. **[Med | AG-A] `src/lib/cache.ts:36-39` — Cache key does not normalise `notes` whitespace/case**
    - **Problem:** `hashCacheKey(options.namespace, validated)` hashes raw `notes` without collapsing whitespace or normalising optional empty `notes` vs `undefined`.
    - **Fix:** Normalise `EventInput` cache keys (collapse `notes` whitespace, omit empty `notes`) so equivalent requests hit the cache.

13. **[Med | AG-C] `tests/unit/core-*.test.ts` — Missing property-style matrix & boundary edge-case tests**
    - **Problem:** No combinatorial test loops over all 7 `EventType` values × boundary dates/budgets/guests (event today, `minBudget`, `maxBudget`, `1` guest, `10_000` guests) to prove `baseline` + `repairArtifact` always produce 0 error rules and exact rupee sums.
    - **Fix:** Add a property-style matrix test in `tests/unit/core-repair.test.ts` / `core-baseline.test.ts`.

14. **[Med | AG-B] `src/ui/results-tabs.ts:280`, `src/ui/agent-room.ts:259` — Files > 200 lines & functions > 30 lines**
    - **Problem:** Both files exceed 200 lines, and `buildTabSet` (39), `createAgentRoom` (38), `buildBudgetTable` (37), `buildTabPair` (36), `buildRoomShell` (35), `buildTrailEntry` (34), `buildLogEntry` (32) exceed 30 lines.
    - **Fix:** Split `results-tabs.ts` (e.g., separate trail/checklist builders) and extract small sub-builders so all files are ≤ 200 lines and all functions ≤ 30 lines.

15. **[Med | AG-B] `src/ui/format.ts:52-104` — Duplicates `src/core/dates.ts`**
    - **Problem:** `parseIsoDateUtc`, `addDaysIso`, and `daysBetweenIso` reimplement `isIsoDate`, `addDays`, and `daysBetween` from `src/core/dates.ts`.
    - **Fix:** Import `isIsoDate`, `addDays`, `daysBetween` from `../core/dates` and remove the duplicated implementations.

16. **[Med | AG-B] `src/ui/form-validate.ts:70,112` — Type casts (`as EventType`)**
    - **Problem:** Uses `raw.eventType as EventType` twice instead of a type-guard helper `isEventType(value: string): value is EventType`.
    - **Fix:** Add a pure type guard `isEventType` and eliminate the `as` casts.

### Low Severity

17. **[Low | AG-C] Magic numbers outside `src/config.ts`**
    - **Problem:** `MS_PER_DAY = 86_400_000` (`dates.ts:8`, `prompts.ts:11`, `format.ts:7`), `ISO_SLICE_END = 10` (`dates.ts:9`, `schemas.ts:11`, `agent-utils.ts:9`, `format.ts:87,95`), `PERCENT_SCALE = 100` (`baseline.ts:23`, `checks.ts:12`, `results-tabs.ts:35`), `FINAL_WEEK_DAYS = 7` & `FINAL_CHECK_DAYS = 2` (`baseline.ts:21-22`), `REQUIRED_WORKSTREAM_COUNT = 3` (`api/mastermind.ts:30`), `MAX_FEEDBACK_ISSUES = 20` & `MASTERMIND_TASK_COUNT = 3` (`schemas.ts:12-13`), `TARGET_*` (`prompts.ts:12-17`).
    - **Fix:** Consolidate shared time/format/schema constants into `src/config.ts` (append-only) and import them.

18. **[Low | AG-A] `src/lib/cache.ts:27`, `src/lib/http.ts:109`, `src/lib/transport.ts:22` — Type assertions (`as`)**
    - **Problem:** Three `as` casts in `src/lib/` (`Record<string, unknown>`, `AsyncIterable<...>`, `response.json() as T`).
    - **Fix:** Replace `cache.ts:27` with `Object.entries(value)` (zero cast) and validate/narrow cleanly where practical.

19. **[Low | AG-C] `.env.example:4-6` — Non-empty default values**
    - **Problem:** `AGENTS.md` states "Keep `.env.example` with empty values", but lines 4–6 have `GEMINI_MODEL=gemini-flash-lite-latest`, etc.
    - **Fix:** Clear values to `GEMINI_MODEL=`, `GEMINI_FALLBACK_MODEL=`, `GEMINI_EMBED_MODEL=` (with defaults documented in comments).

20. **[Low | AG-B] `src/styles.css:3-26` — Contrast ratios not documented & `src/ui/*` internal JSDoc**
    - **Problem:** All foreground tokens pass ≥ 5.70:1 against all surface tokens, but ratios aren't documented in `src/styles.css`. Internal helpers in `src/ui/{app,agent-room,results,results-tabs,export}.ts` lack JSDoc.
    - **Fix:** Add a contrast-ratio table comment above `:root` in `src/styles.css` and concise JSDoc on UI helpers.
