# Testing

Encore is tested in layers, from pure rules up to the deployed app. Every layer runs offline except the optional live run.

| Layer            | Tool                               | What it proves                                                                                                                                                    | Command                       |
| ---------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Rules and dates  | Vitest                             | Each of the 18 rules fires exactly when it should; UTC date maths has no timezone or DST drift                                                                    | `npm test`                    |
| Property matrix  | Vitest (`core-properties.test.ts`) | For all 7 event types × lead times (including the event being today) × budgets × 1–10,000 guests, the baseline plan passes every rule and the budget sums exactly | `npm test`                    |
| Repair           | Vitest                             | Any broken draft comes out of `repairArtifact` error-free, with integer rupees that sum to the budget                                                             | `npm test`                    |
| Orchestrator     | Vitest + fake transport            | Send-back loop, two-round cap, critic short-circuit, parallel workstreams, fallback on transport failure                                                          | `npm test`                    |
| API and security | Vitest                             | 400/405/413/415/429 paths, strict schemas, prompt-injection wrapping, output sanitising, timeouts, cache                                                          | `npm test`                    |
| UI helpers       | Vitest                             | Formatting, validation, share-link round trip, `.ics` output, theme preference handling                                                                           | `npm test`                    |
| Journey and a11y | Playwright + axe                   | The full user journey on desktop and 360 px mobile, 200% zoom, share-link hydration, zero axe violations                                                          | `npm run e2e`                 |
| Live             | `scripts/live-run.ts`              | Real Gemini runs against the deployed URL: timing, send-back rounds, exact totals                                                                                 | `npx tsx scripts/live-run.ts` |

## Coverage

`npm run test:coverage` enforces at least 95% on statements, branches, functions and lines for `api/`, `src/core/` and `src/lib/`. Current: **99.7% statements, 96.9% branches, 100% functions, 100% lines** (347 tests).

All Gemini calls are mocked in unit tests, so the suite needs no API key and no network.

## One command

```bash
npm run check   # lint + typecheck + tests with coverage + build + e2e
```

The same gate, including the Playwright + axe suite, runs in GitHub Actions on every push: `.github/workflows/ci.yml`.
