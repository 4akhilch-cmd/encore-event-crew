# [PW] QUEUE-AG-A2 — Live end-to-end hardening (deadline 13:00 IST)

Same ownership as before (`api/**`, `src/lib/**`, `src/core/orchestrator.ts`, your tests). The app is LIVE at https://encore-event-crew.vercel.app with a real Gemini key (local key is in `.env.local`).

### Task 1 — Real run

Write `scripts/live-run.ts` (run with `npx tsx scripts/live-run.ts [baseUrl]`, default the live URL) that calls `runCrew` with `createHttpTransport` (absolute base URL) for 3 inputs: wedding 150 guests ₹6,00,000 +75 days; conference 400 guests ₹15,00,000 +40 days; birthday 30 guests ₹40,000 +9 days. Print: total time, each AgentEvent (agent, kind, message), rounds, repaired, source. If `tsx` is missing, use `node --experimental-strip-types` or a tiny compiled script; do not add dependencies.

### Task 2 — Fix what the real run shows

- Any endpoint returning `source:"fallback"` on the live site → find why (schema too strict? timeout? 429?) and fix prompts/schemas so Gemini output passes.
- Total time for one plan must be < 25 s. If slow: lower output size, keep rounds at 2, make sure the 3 workstreams really run in parallel.
- Workhorse revisions must actually fix the Devil's Advocate's error issues (put each issue code + message + the exact required numbers in the revision prompt). Goal: most plans get approved after ≤ 1 revision; repair is the last resort.
- Messages in events must read naturally for a demo.

### Task 3

Run `powershell -File C:\dev\hackathon-kit\scripts\check.ps1 -Path C:\dev\promptwars-ss -SkipE2E`, commit only your files. Write the live-run output summary (times, sources, rounds) into `briefs/DONE-AG-A2.md`. Don't push, don't deploy — I do that.
