# Rules for the coding agent

This repo is judged on: **Code Quality, Security, Efficiency, Testing, Accessibility, Problem Statement Alignment** (AI auto-scorer) (copy them from the event page). Every change must keep or improve all of them. Read `docs/SPEC.md` first.

## Always
- Follow `docs/SPEC.md`. Don't add features outside it.
- **Stack:**
  - TypeScript strict everywhere (`noUncheckedIndexedAccess` on)
  - Vite frontend in `src/`, vanilla ES modules, no UI framework, no CDN
  - Vercel serverless functions in `api/` (copy `api/mastermind.ts` for new ones, and add the route to `API_ROUTES` in `vite.config.ts`)
  - `@google/genai` for Gemini (via `src/lib/gemini.ts`), `zod` for validation
- **Rules decide, AI explains:**
  - Numbers, scores, dates, rankings and decisions come only from `src/core/`.
  - Gemini output is always schema-validated and has a deterministic fallback.
- **Untrusted input and output:**
  - Treat all user text and all model output as untrusted.
  - Put user text in prompts only through `buildUserPrompt` (wraps it in `<user_input>`).
  - Render with `textContent` only. Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, inline scripts, inline styles or inline event handlers.
- **Secrets:** never commit them. Keys only from `process.env`. Keep `.env.example` with empty values.
- **Code style:**
  - Small pure functions (40 lines max, enforced by ESLint).
  - Constants in `src/config.ts`, no magic numbers elsewhere.
  - JSDoc on every exported function, type and module.
- **Tests:**
  - Every new function gets Vitest tests in `tests/unit/`.
  - Coverage ≥ 95% on `src/core` and `src/lib` (enforced).
  - Mock Gemini in tests, so no test needs a network or a key.
  - Every new screen gets an axe check in `tests/e2e/`.
- **Check after every phase:**
  - Run `npm run check`, then `npm run summary`.
  - Fix everything before moving on.
  - Report only the counts (tests passed, coverage %), not full logs.
- **Accessibility:** WCAG 2.2 AA: labels on every input, visible focus, 4.5:1 contrast, works at 360 px wide, respects reduced motion.
- **Git:**
  - Small commits with conventional messages (`feat:`, `test:`, `docs:`, `chore:`).
  - Commit after each green phase. Do not push; the human pushes.
- **Unclear spec:** choose the simplest option that satisfies it, and note it in `docs/DECISIONS.md`.
