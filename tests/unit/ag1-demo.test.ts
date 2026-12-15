import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDemoInput, createDemoTransport } from '../../src/core/ag1/demo-fixture';
import { checkArtifact, checkInput } from '../../src/core/checks';
import { runCrew } from '../../src/core/orchestrator';
import type { AgentEvent } from '../../src/core/types';
import { DEMO_VIEW, registerDemoRunner, startDemo } from '../../src/ui/ag1/demo';
import { installFakeDom } from './ag1-dom-helper';

describe('core/ag1/demo-fixture & ui/ag1/demo', () => {
  afterEach(() => {
    registerDemoRunner(null);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('replays a realistic 3-agent argument whose final plan passes every deterministic rule', async () => {
    const input = buildDemoInput('2026-12-16');
    const events: AgentEvent[] = [];
    const plan = await runCrew(input, createDemoTransport(0), (ev) => {
      events.push(ev);
    });

    const rejects = events.filter((e) => e.kind === 'reject');
    expect(rejects.length).toBeGreaterThanOrEqual(2);
    expect(plan.rounds).toEqual({ schedule: 1, budget: 1, checklist: 1 });
    expect(checkInput(plan.input).filter((i) => i.severity === 'error')).toEqual([]);
    expect(checkArtifact(plan.input, { workstream: 'schedule', items: plan.schedule })).toEqual([]);
    expect(checkArtifact(plan.input, { workstream: 'budget', lines: plan.budget })).toEqual([]);
    expect(checkArtifact(plan.input, { workstream: 'checklist', items: plan.checklist })).toEqual(
      [],
    );
  });

  it('paces events with timers and emits them in order via startDemo()', async () => {
    vi.useFakeTimers();
    const kinds: string[] = [];
    registerDemoRunner((input, transport) =>
      runCrew(input, transport, (ev) => {
        kinds.push(ev.kind);
      }),
    );

    const promise = startDemo(1_000);
    await vi.runAllTimersAsync();
    const plan = await promise;
    expect(kinds[0]).toBe('start');
    expect(kinds[1]).toBe('plan');
    expect(kinds).toContain('reject');
    expect(kinds).toContain('revise');
    expect(kinds[kinds.length - 1]).toBe('done');
    expect(plan.budget.reduce((a, l) => a + l.amount, 0)).toBe(600_000);
  });

  it('registers #demo AppView cleanly', () => {
    const restore = installFakeDom();
    try {
      const root = document.createElement('div');
      expect(DEMO_VIEW.render('play', root)).toBe(true);
      expect(root.textContent).toContain('Encore — Live 3-Agent Demo');
    } finally {
      restore();
    }
  });
});
