/**
 * @module ui/ag1/demo
 * Instant 12-second key-free demo runner (`startDemo()`) and `#demo=` AppView.
 * Runs the real `runCrew()` orchestrator against `createDemoTransport()` so
 * every AgentEvent flows through the live Agent room, voices, and Results tabs.
 */
import { buildDemoInput, createDemoTransport } from '../../core/ag1/demo-fixture';
import { runCrew } from '../../core/orchestrator';
import type { AgentEvent, AgentTransport, EventInput, FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import { todayIso } from '../format';
import { createResultsView } from '../results';
import type { AppView } from '../tools/types';
import { setActivePlan } from './plan-store';

type DemoRunnerHook = (input: EventInput, transport: AgentTransport) => Promise<FinalPlan>;

let demoRunnerHook: DemoRunnerHook | null = null;

/**
 * Allows the main app (`app.ts`) to wire its live `agentRoom` + `resultsView`
 * pipeline into `startDemo()`.
 * @param hook Runner callback accepting `(input, transport)`.
 */
export function registerDemoRunner(hook: DemoRunnerHook | null): void {
  demoRunnerHook = hook;
}

function renderStandaloneFallback(plan: FinalPlan): void {
  const root = document.getElementById('app') ?? document.body;
  const results = createResultsView();
  root.append(results.section);
  results.show(plan);
}

/**
 * Starts the 12-second key-free live demo using the real `runCrew` orchestrator
 * and a deterministic in-memory transport with 2+ send-backs.
 * @param stepDelayMs Optional per-step delay override (`1200` ms default).
 * @returns Resolved `FinalPlan` once the crew finishes.
 */
export async function startDemo(stepDelayMs = 1_200): Promise<FinalPlan> {
  const input = buildDemoInput(todayIso());
  const transport = createDemoTransport(stepDelayMs);
  setActivePlan(null);
  if (demoRunnerHook) {
    const plan = await demoRunnerHook(input, transport);
    setActivePlan(plan);
    return plan;
  }
  const events: AgentEvent[] = [];
  const plan = await runCrew(input, transport, (ev) => {
    events.push(ev);
  });
  setActivePlan(plan);
  renderStandaloneFallback(plan);
  return plan;
}

/** Full-page `#demo=<anything>` AppView that launches the 12-second demo. */
export const DEMO_VIEW: AppView = {
  hashPrefix: 'demo',
  /** Renders the standalone live 3-agent demo shell and starts `runCrew`. */
  render(_payload: string, root: HTMLElement): boolean {
    clear(root);
    const wrap = el('main', { className: 'ag1-demo-shell' });
    const status = el('p', {
      className: 'ag1-crew-note',
      text: 'Starting the 12-second Encore crew demo…',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    const log = el('ol', { className: 'ag1-demo-log' });
    wrap.append(
      el('h1', { className: 'ag1-judge-title', text: 'Encore — Live 3-Agent Demo' }),
      status,
      log,
    );
    root.append(wrap);
    const input = buildDemoInput(todayIso());
    void runCrew(input, createDemoTransport(1_200), (ev) => {
      log.append(el('li', { text: `[${ev.agent}] ${ev.message}` }));
    }).then((plan) => {
      status.textContent = 'Demo complete! Explore the Results tabs below.';
      setActivePlan(plan);
      const results = createResultsView();
      wrap.append(results.section);
      results.show(plan);
    });
    return true;
  },
};
