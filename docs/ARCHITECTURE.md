# Architecture — Encore

Encore is a multi-agent event planner built around one governing rule: **deterministic rules decide correctness; AI agents decompose, draft, critique and revise within those boundaries.**

---

## 1. End-to-end request flow

```mermaid
sequenceDiagram
  participant UI as Browser UI (src/ui)
  participant Orch as Orchestrator (src/core/orchestrator.ts)
  participant API as Vercel Functions (api/*)
  participant Gem as Gemini (gemini-flash-lite-latest)
  participant Core as Rules Engine (src/core/{checks,repair,baseline}.ts)

  UI->>Orch: runCrew(input, transport, onEvent)
  Orch->>API: POST /api/mastermind { input }
  API->>Gem: generateJson(MASTERMIND_PROMPT, schema)
  Gem-->>API: { summary, tasks[3] } (or error)
  API-->>Orch: { source, plan } (falls back to baselineMastermind)
  Orch-->>UI: onEvent('plan')

  par For each workstream (schedule, budget, checklist)
    Orch->>API: POST /api/workhorse { input, task, feedback: [] }
    API->>Gem: generateJson(WORKHORSE_PROMPT, schema)
    API-->>Orch: { source, artifact } (falls back to baselineArtifact)
    Orch-->>UI: onEvent('draft')

    loop Round 1..2 (EVENT.maxRevisionRounds)
      Orch->>Core: checkArtifact(input, draft)
      opt No deterministic rule errors
        Orch->>API: POST /api/critic { input, artifact }
        API-->>Orch: AI_BLOCKER (≤ 1) + AI_REVIEW warnings (≤ 3 total)
      end
      alt No 'error' issues
        Orch-->>UI: onEvent('approve')
      else Has 'error' issues (rule error or AI_BLOCKER before final round)
        Orch-->>UI: onEvent('reject', issues)
        Orch->>API: POST /api/workhorse { input, task, feedback, previous }
        Orch-->>UI: onEvent('revise')
      end
    end

    opt Still has 'error' issues after round 2
      Orch->>Core: repairArtifact(input, draft)
      Orch-->>UI: onEvent('repair')
    end
  end

  Orch-->>UI: FinalPlan (schedule, budget, checklist, rounds, repaired, events, source)
```

---

## 2. The parallel send-back loop

`runCrew(input, transport, onEvent)` in `src/core/orchestrator.ts` coordinates the crew:

1. **Mastermind phase:** Requests a 3-task breakdown (`schedule`, `budget`, `checklist`). If the model omits any workstream, the missing task is filled from `baselineMastermind(input)` so all three workstreams always run.
2. **Parallel execution (`Promise.all`):** Because schedule milestones, rupee allocations and action checklists only depend on `EventInput` and their Mastermind brief, all three workstreams execute concurrently — cutting wall-clock latency to roughly a single workstream's duration.
3. **Review & send-back (max 2 rounds):**
   - On each round, `checkArtifact(input, draft)` runs synchronously in memory first. If deterministic rule errors already exist, `/api/critic` is **short-circuited** (saving a Gemini call and 1–3 s of latency) and the draft is sent straight back to Workhorse.
   - When deterministic rules pass, `/api/critic` evaluates domain blind spots and may return at most one `AI_BLOCKER` (`severity: 'error'`) plus advisory `AI_REVIEW` warnings (max `EVENT.maxAiIssues = 3` total). On the final round (`round === EVENT.maxRevisionRounds`), `allowBlocker` is `false` so any `AI_BLOCKER` is downgraded to a warning and never triggers deterministic `repairArtifact`.
   - `hasErrors(issues)` inspects `severity === 'error'` (covering deterministic rule errors as well as an active `AI_BLOCKER`). If `false`, Devil's Advocate emits `approve` and the loop exits immediately.
   - If `true`, Devil's Advocate emits `reject` with the specific offending rules or `AI_BLOCKER` reason (for example, `"Budget adds up to ₹6,42,000 — ₹42,000 over your ₹6,00,000."`), and Workhorse is invoked with both the `issues` list and `previous: draft` to revise.
4. **Deterministic post-loop guarantee:** If a draft still triggers any `error` rule after `EVENT.maxRevisionRounds` (2), `repairArtifact(input, draft)` deterministically fixes it and emits `repair` (`REPAIRED BY RULES` in the UI).

---

## 3. Multi-layer fallback strategy

Encore is designed so a user run **never crashes or dead-ends**, whether Gemini times out, quota is exhausted, malformed JSON is returned, or `GEMINI_API_KEY` is unset:

| Failure mode                                                                           | Where handled                                            | Fallback behaviour                                                                                                                                                         |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing `GEMINI_API_KEY`, model timeout (`10 s`), HTTP `429`/`503`, or schema mismatch | `api/mastermind.ts`, `api/workhorse.ts`, `api/critic.ts` | Server logs reason via `classifyFallbackReason` and returns `{ source: 'fallback', ... }` using `baselineMastermind`, `baselineArtifact`, or `[]` for critic.              |
| Network drop or non-2xx HTTP status between browser and `/api/*`                       | `src/core/orchestrator.ts`                               | Transport wrapper catches the error, emits an `AgentEvent` (`kind: 'fallback'`), substitutes `baselineMastermind` / `baselineArtifact` / `[]`, and continues the crew run. |
| Model still produces invalid sums or out-of-range dates after 2 revisions              | `src/core/repair.ts`                                     | `repairArtifact` fixes numbers, floors, dates, ordering, event-day milestone and minimum item counts without throwing.                                                     |

`FinalPlan.source` tracks provenance honestly: `'ai'` when every call succeeded via Gemini, `'fallback'` when purely deterministic, and `'mixed'` when some steps used Gemini and others fell back.

---

## 4. Why rules decide (and AI explains)

LLMs excel at domain texture — knowing that an Indian wedding needs a mehendi slot or a tech conference needs a speaker CFP and Wi-Fi load check — yet frequently drift on arithmetic constraints and date boundaries:

- **Exact rupee sums:** Budget splits generated token-by-token routinely miss the target sum by thousands of rupees. `checkBudgetSumMismatch` catches discrepancies > ₹1, and `repairArtifact` allocates integer rupees across floors (`MIN_CATERING_PER_GUEST * guests` and `≥ 5 %` contingency) so the last line absorbs rounding to the exact rupee.
- **One-way critic authority:** Allowing an LLM critic to _waive_ broken math or dates creates false negatives when both generator and critic hallucinate. In Encore, `src/core/checks.ts` holds non-negotiable veto power on numbers, counts and dates, while `/api/critic` can additionally flag `AI_REVIEW` warnings or block a draft with an `AI_BLOCKER` send-back — never override a failed rule.
- **UTC-only date arithmetic:** Browser and serverless timezones differ (`IST` vs `UTC`). `src/core/dates.ts` parses and formats `YYYY-MM-DD` strings strictly at UTC midnight (`T00:00:00.000Z`), eliminating off-by-one day shifts.
- **Security boundary:** Wrapping untrusted user notes in `<user_input>` tags, validating every boundary with `zod`, enforcing a strict CSP and rendering exclusively via `textContent` ensures neither prompt injection nor model output can execute script or corrupt financial totals.
