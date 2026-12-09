# [PW] ROUND 2 — from "done" to 100/100 (hard stop 13:30 IST)

Project `C:\dev\promptwars-ss` (live: https://encore-event-crew.vercel.app, repo: https://github.com/4akhilch-cmd/encore-event-crew).

## How we are judged (learned from winning the last PromptWars with 97.46, #1 of 852)

An AI evaluator reads the GitHub repo and scores six criteria 0–100: **Code Quality, Security, Efficiency, Testing, Accessibility, Problem Statement Alignment**. Last time we scored 100 on everything except **Code Quality = 89**. So Code Quality is where the points are. The evaluator reads the repo as text: file/function size, duplication, naming, comments/JSDoc, structure, consistency, dead code, config hygiene, docs that match the code, and how clearly the code maps to the problem statement. It cannot click the UI, so everything must be visible and provable in the repo.

Problem statement (exact): web app where the user enters **event type, date, budget and number of guests**; three AI agents create a **schedule, budget split and checklist** — **Mastermind** breaks down and assigns the task, **Workhorse** completes each step, **Devil's Advocate** checks for mistakes and sends work back.

Shared rules for all: read `AGENTS.md` + `docs/SPEC.md`; stay in your owned files; run `powershell -File C:\dev\hackathon-kit\scripts\check.ps1 -Path C:\dev\promptwars-ss -SkipE2E` (AG-B: without -SkipE2E at the end) and keep it green; commit small, only your files, never push; no new dependencies; don't ask questions.

---

## EVALUATOR (fresh conversation, AG2) — be the strictest judge alive

You did NOT write this code. Act exactly like the hackathon's AI evaluator, but harsher.

1. Read the whole repo (every file in `api/`, `src/`, `tests/`, configs, `README.md`, `docs/`). Measure: longest files and functions (list top 10 with line counts), duplicated logic, any `any`/casts/non-null `!`, magic numbers outside `src/config.ts`, missing JSDoc, inconsistent naming, dead/unused exports, TODOs, error handling gaps, prompt-injection paths, unvalidated model output, CSP/headers, rate limits, cache use, parallelism, test gaps (untested branches, missing negative tests, e2e/axe coverage), a11y gaps in `src/ui` (labels, focus order, live regions, contrast tokens, reduced motion, 360 px), and literal alignment with every phrase of the problem statement.
2. Write `docs/EVAL.md`: a score 0–100 per criterion with a one-line justification, the predicted overall, then **every drawback**, each with: severity (High/Med/Low), file:line, the exact fix, and which owner should do it (AG-A = `api/**`, `src/lib/**`, `src/core/orchestrator.ts`; AG-C = other `src/core/*`, `README.md`, `docs/*`, `src/config.ts`; AG-B = `src/ui/**`, `src/styles.css`, `index.html`, `tests/e2e/**`). Sort by points gained per minute of work. Commit `docs/EVAL.md` by **12:45** (others are waiting for it), then keep auditing and append a "Round 2" section by 13:10.
   Do not edit any code yourself.

---

## AG-A (backend, existing conversation)

Start immediately; at 12:45 also read `docs/EVAL.md` and do every item assigned to AG-A.

1. **Code quality pass on your files**: split any file > 200 lines (`src/lib/gemini.ts` is ~350 — split into `gemini-config.ts`, `gemini-client.ts`, `gemini-errors.ts` or similar, keeping the public API) and any function > 30 lines; remove duplication across the three `api/*.ts` handlers (one shared factory for agent endpoints); no `any`, no non-null `!`, no magic numbers; full JSDoc with `@param`/`@returns` on exports; consistent naming.
2. **Efficiency**: cache key normalisation for identical inputs, make sure the 3 workstreams + critic calls run in parallel, and short-circuit the AI critic when rule errors already force a send-back (saves a Gemini call). Add a test proving it.
3. **Security**: test that a prompt-injection string in `notes` stays inside `<user_input>` and cannot change output shape; test oversize body → 413, wrong content-type → 415 (if the http helper supports it); model output with HTML is sanitised.
4. Write `briefs/DONE-R2-A.md`.

## AG-C (rules + docs, existing conversation)

Start immediately; at 12:45 also read `docs/EVAL.md` and do every item assigned to AG-C.

1. **Code quality pass** on `src/core/{dates,baseline,checks,repair}.ts`: functions ≤ 30 lines, rule table pattern for checks (array of `{code, severity, workstream, test}` instead of long if-chains if that is cleaner), no duplication, full JSDoc, no magic numbers (move to `src/config.ts`, append only).
2. **Testing**: property-style tests (loop over all 7 event types × several dates/budgets/guest counts) asserting baseline + repair always pass every error rule and budgets sum exactly. Edge cases: event today, budget at min/max, 1 guest, 10,000 guests.
3. **Problem Statement Alignment in docs**: README top section "How Encore answers the brief" — a table mapping every phrase of the problem statement to the exact file/function that implements it (inputs → `src/ui/form.ts`, Mastermind → `api/mastermind.ts` + prompt, Workhorse → …, Devil's Advocate → `api/critic.ts` + `src/core/checks.ts` + send-back loop in `src/core/orchestrator.ts`, schedule/budget split/checklist → …). Add an "Evaluation evidence" section: test count, coverage numbers, a11y (axe) results, security controls list, efficiency numbers from the live runs (`briefs/DONE-AG-A3.md`). Keep README accurate — every claim must be true in the code.
4. Add `docs/AGENTS-DESIGN.md` explaining the three agents' prompts, the send-back protocol (issue codes, severities, max rounds, repair), and why rules decide while AI explains.
5. Write `briefs/DONE-R2-C.md`.

## AG-B (frontend, existing conversation, AG3)

Start immediately; at 12:45 also read `docs/EVAL.md` and do every item assigned to AG-B.

1. **New features judges will love** (each small, accessible, tested):
   - **Live "argument" view**: in the Agent room, a rejection visibly links the Devil's Advocate's issue to the Workhorse's revision ("Round 1 → Sent back: … → Round 2 → Fixed: …") with a clear before/after for that workstream.
   - **Shareable plan link**: encode the input in the URL hash (`#plan=` base64url JSON, validated with the same limits on load) so a shared link re-runs the plan; "Copy share link" button.
   - **Budget insight strip**: per-guest cost, contingency %, and the largest category, computed from the final plan (pure helper + unit test).
   - **Checklist countdown**: items due in the next 7 days highlighted; "Overdue" if past.
2. **Accessibility to the max**: skip link, landmark roles, heading order, `aria-busy` on the room while running, focus moves to results heading when done, `prefers-reduced-motion`, high-contrast focus ring, every colour token ≥ 4.5:1 (document the token contrast ratios in a comment in `styles.css`), works at 360 px and 200% zoom. Axe: zero violations of ANY severity on form, running state and results.
3. **Code quality**: split any `src/ui` file > 200 lines and functions > 30 lines; shared DOM helpers; JSDoc; no magic numbers.
4. Keep the visual direction; make the Agent room feel alive (subtle, reduced-motion safe). Leave code clean — a human polishes the UI after 13:30.
5. Write `briefs/DONE-R2-B.md`.
