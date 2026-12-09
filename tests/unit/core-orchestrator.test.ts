import { describe, expect, it, vi } from 'vitest';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import type {
  AgentEvent,
  AgentTransport,
  Artifact,
  EventInput,
  Issue,
  MastermindTask,
  Source,
} from '../../src/core/types';
import { runCrew } from '../../src/core/orchestrator';

const sampleInput: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  today: '2026-12-09',
};

function makeGoodTransport(source: Source = 'ai'): AgentTransport {
  return {
    mastermind: vi.fn((input: EventInput) =>
      Promise.resolve({ source, plan: baselineMastermind(input) }),
    ),
    workhorse: vi.fn((input: EventInput, task: MastermindTask) =>
      Promise.resolve({ source, artifact: baselineArtifact(input, task.workstream) }),
    ),
    critic: vi.fn(() => Promise.resolve({ source, issues: [] as readonly Issue[] })),
  };
}

describe('core/orchestrator runCrew', () => {
  it('approves all workstreams on first review with source=ai and ordered events', async () => {
    const events: AgentEvent[] = [];
    const transport = makeGoodTransport('ai');
    transport.critic = vi.fn((_input: EventInput, artifact: Artifact) =>
      Promise.resolve({
        source: 'ai' as const,
        issues: [
          {
            code: 'AI_REVIEW',
            severity: 'warning' as const,
            message: 'Consider rain backup.',
            workstream: artifact.workstream,
          },
        ],
      }),
    );

    const plan = await runCrew(sampleInput, transport, (e) => events.push(e));
    expect(plan.source).toBe('ai');
    expect(plan.repaired).toEqual([]);
    expect(plan.rounds).toEqual({ schedule: 0, budget: 0, checklist: 0 });
    expect(plan.schedule.length).toBeGreaterThan(0);
    expect(plan.budget.length).toBeGreaterThan(0);
    expect(plan.checklist.length).toBeGreaterThan(0);
    expect(events[0]?.kind).toBe('start');
    expect(events[1]?.kind).toBe('plan');
    expect(events[events.length - 1]?.kind).toBe('done');
    expect(events.filter((e) => e.kind === 'approve')).toHaveLength(3);
    expect(
      events.find((e) => e.kind === 'approve' && e.workstream === 'schedule')?.message,
    ).toContain('watch-out');
  });

  it('rejects budget, revises in round 1, and approves with human-readable messages', async () => {
    const events: AgentEvent[] = [];
    const transport = makeGoodTransport('ai');
    let budgetCalls = 0;
    transport.workhorse = vi.fn((input: EventInput, task: MastermindTask) => {
      if (task.workstream === 'budget') {
        budgetCalls += 1;
        if (budgetCalls === 1) {
          return Promise.resolve({
            source: 'ai' as const,
            artifact: {
              workstream: 'budget' as const,
              lines: [{ category: 'Venue', amount: 642_000, note: 'Over' }],
            },
          });
        }
      }
      return Promise.resolve({
        source: 'ai' as const,
        artifact: baselineArtifact(input, task.workstream),
      });
    });

    const plan = await runCrew(sampleInput, transport, (e) => events.push(e));
    expect(plan.rounds).toEqual({ schedule: 0, budget: 1, checklist: 0 });
    expect(plan.repaired).toEqual([]);
    const rejectEvent = events.find((e) => e.kind === 'reject' && e.workstream === 'budget');
    expect(rejectEvent?.message).toContain('Sent back the budget:');
    const approveEvent = events.find((e) => e.kind === 'approve' && e.workstream === 'budget');
    expect(approveEvent?.message).toBe('Approved the budget after 1 revision.');
  });

  it('approves after 2 revisions when round 2 fixes the error', async () => {
    const events: AgentEvent[] = [];
    const transport = makeGoodTransport('ai');
    let budgetCalls = 0;
    transport.workhorse = vi.fn((input: EventInput, task: MastermindTask) => {
      if (task.workstream === 'budget') {
        budgetCalls += 1;
        if (budgetCalls <= 2) {
          return Promise.resolve({
            source: 'ai' as const,
            artifact: {
              workstream: 'budget' as const,
              lines: [{ category: 'Venue', amount: 650_000, note: 'Still over' }],
            },
          });
        }
      }
      return Promise.resolve({
        source: 'ai' as const,
        artifact: baselineArtifact(input, task.workstream),
      });
    });

    const plan = await runCrew(sampleInput, transport, (e) => events.push(e));
    expect(plan.rounds.budget).toBe(2);
    expect(plan.repaired).toEqual([]);
    const approveEvent = events.find((e) => e.kind === 'approve' && e.workstream === 'budget');
    expect(approveEvent?.message).toBe('Approved the budget after 2 revisions.');
  });

  it('sends back on round-1 AI_BLOCKER and downgrades remaining AI_BLOCKER on final round without repair', async () => {
    const events: AgentEvent[] = [];
    const transport = makeGoodTransport('ai');
    transport.critic = vi.fn((_input: EventInput, artifact: Artifact) => {
      if (artifact.workstream === 'checklist') {
        return Promise.resolve({
          source: 'ai' as const,
          issues: [
            {
              code: 'AI_BLOCKER',
              severity: 'error' as const,
              message: 'no rain backup for an outdoor wedding.',
              workstream: 'checklist' as const,
            },
          ],
        });
      }
      return Promise.resolve({ source: 'ai' as const, issues: [] as readonly Issue[] });
    });

    const plan = await runCrew(sampleInput, transport, (e) => events.push(e));
    expect(plan.rounds).toEqual({ schedule: 0, budget: 0, checklist: 1 });
    expect(plan.repaired).toEqual([]);
    const rejectEvent = events.find((e) => e.kind === 'reject' && e.workstream === 'checklist');
    expect(rejectEvent?.message).toBe(
      'Sent back the checklist: no rain backup for an outdoor wedding.',
    );
    const approveEvent = events.find((e) => e.kind === 'approve' && e.workstream === 'checklist');
    expect(approveEvent?.message).toBe(
      'Approved the checklist after 1 revision (with 1 watch-out).',
    );
  });

  it('repairs with rules when still wrong after 2 rounds', async () => {
    const events: AgentEvent[] = [];
    const transport = makeGoodTransport('ai');
    transport.workhorse = vi.fn((input: EventInput, task: MastermindTask) => {
      if (task.workstream === 'budget') {
        return Promise.resolve({
          source: 'ai' as const,
          artifact: {
            workstream: 'budget' as const,
            lines: [{ category: 'Venue', amount: 700_000, note: 'Always over' }],
          },
        });
      }
      return Promise.resolve({
        source: 'ai' as const,
        artifact: baselineArtifact(input, task.workstream),
      });
    });

    const plan = await runCrew(sampleInput, transport, (e) => events.push(e));
    expect(plan.rounds.budget).toBe(2);
    expect(plan.repaired).toEqual(['budget']);
    expect(events.some((e) => e.kind === 'repair' && e.workstream === 'budget')).toBe(true);
    expect(plan.budget.reduce((s, l) => s + l.amount, 0)).toBe(sampleInput.budget);
  });

  it('falls back cleanly when transport throws, fills missing tasks, and computes fallback/mixed source', async () => {
    const events: AgentEvent[] = [];
    const failingTransport: AgentTransport = {
      mastermind: vi.fn().mockRejectedValue(new Error('down')),
      workhorse: vi.fn().mockRejectedValue(new Error('down')),
      critic: vi.fn().mockRejectedValue(new Error('down')),
    };
    const fallbackPlan = await runCrew(sampleInput, failingTransport, (e) => events.push(e));
    expect(fallbackPlan.source).toBe('fallback');
    expect(events.filter((e) => e.kind === 'fallback').length).toBeGreaterThanOrEqual(4);

    const mixedTransport: AgentTransport = {
      mastermind: vi.fn(() =>
        Promise.resolve({
          source: 'ai' as const,
          plan: {
            summary: 'Partial plan',
            tasks: [
              {
                id: 't1',
                workstream: 'schedule' as const,
                title: 'Only schedule',
                instructions: 'Plan it.',
              },
            ],
          },
        }),
      ),
      workhorse: vi.fn((input: EventInput, task: MastermindTask) => {
        if (task.workstream === 'checklist') {
          return Promise.resolve({
            source: 'ai' as const,
            artifact: baselineArtifact(input, 'schedule'),
          });
        }
        return Promise.resolve({
          source: task.workstream === 'schedule' ? ('ai' as const) : ('fallback' as const),
          artifact: baselineArtifact(input, task.workstream),
        });
      }),
      critic: vi.fn(() => Promise.resolve({ source: 'fallback' as const, issues: [] })),
    };

    const mixedEvents: AgentEvent[] = [];
    const mixedPlan = await runCrew(sampleInput, mixedTransport, (e) => mixedEvents.push(e));
    expect(mixedPlan.source).toBe('mixed');
    expect(mixedPlan.mastermind.tasks).toHaveLength(3);
    expect(mixedEvents.some((e) => e.kind === 'fallback' && e.workstream === 'checklist')).toBe(
      true,
    );
  });
});
