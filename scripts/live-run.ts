/**
 * @file Live end-to-end runner for the three-agent event crew.
 * Usage:
 *   node --experimental-strip-types scripts/live-run.ts [baseUrl]
 *   npx tsx scripts/live-run.ts [baseUrl]
 */
import { addDays } from '../src/core/dates.ts';
import { runCrew } from '../src/core/orchestrator.ts';
import type { EventInput } from '../src/core/types.ts';
import { createHttpTransport } from '../src/lib/transport.ts';

const DEFAULT_BASE_URL = 'https://encore-event-crew.vercel.app';
const baseUrl = (process.argv[2] ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
const today = new Date().toISOString().slice(0, 10);

interface Scenario {
  readonly label: string;
  readonly input: EventInput;
}

const SCENARIOS: readonly Scenario[] = [
  {
    label: 'Wedding (150 guests, ₹6,00,000, +75 days)',
    input: {
      eventType: 'wedding',
      eventDate: addDays(today, 75),
      budget: 600_000,
      guests: 150,
      notes: 'Outdoor lawn ceremony with evening reception',
      today,
    },
  },
  {
    label: 'Conference (400 guests, ₹15,00,000, +40 days)',
    input: {
      eventType: 'conference',
      eventDate: addDays(today, 40),
      budget: 1_500_000,
      guests: 400,
      notes: 'Single-day tech conference with two tracks and keynote stage',
      today,
    },
  },
  {
    label: 'Birthday (30 guests, ₹40,000, +9 days)',
    input: {
      eventType: 'birthday',
      eventDate: addDays(today, 9),
      budget: 40_000,
      guests: 30,
      notes: 'Evening rooftop dinner party',
      today,
    },
  },
];

const transport = createHttpTransport(fetch, baseUrl);

const PAUSE_MS = Number(process.env['LIVE_RUN_PAUSE_MS'] ?? '20000');

console.log(`Live run against: ${baseUrl} (today=${today})\n`);

for (let i = 0; i < SCENARIOS.length; i += 1) {
  const scenario = SCENARIOS[i];
  if (!scenario) continue;
  if (i > 0 && PAUSE_MS > 0) {
    console.log(`(waiting ${String(Math.round(PAUSE_MS / 1000))}s to respect free-tier RPM...)\n`);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  console.log(`=== ${scenario.label} ===`);
  const startedAt = Date.now();
  const plan = await runCrew(scenario.input, transport, (event) => {
    const ws = event.workstream ? `[${event.workstream}] ` : '';
    const rd = event.round !== undefined ? `(r${String(event.round)}) ` : '';
    console.log(`  [${event.agent}] ${event.kind} ${ws}${rd}${event.message}`);
  });
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`  Total time: ${elapsedSec}s`);
  console.log(`  Source:     ${plan.source}`);
  console.log(`  Rounds:     ${JSON.stringify(plan.rounds)}`);
  console.log(`  Repaired:   ${JSON.stringify(plan.repaired)}`);
  console.log(
    `  Counts:     schedule=${String(plan.schedule.length)}, budget=${String(plan.budget.length)} (sum=₹${String(plan.budget.reduce((s, l) => s + l.amount, 0))}), checklist=${String(plan.checklist.length)}\n`,
  );
}
