import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { createCriticHandler } from '../../api/critic';
import { createMastermindHandler } from '../../api/mastermind';
import { createWorkhorseHandler } from '../../api/workhorse';
import type { EventInput, MastermindTask } from '../../src/core/types';
import { clampEventInputToday } from '../../src/lib/agent-utils';
import { TtlLruCache } from '../../src/lib/cache';
import type { GeminiClient } from '../../src/lib/gemini';
import type { ApiHandler, ApiResponse } from '../../src/lib/http';
import { SlidingWindowRateLimiter } from '../../src/lib/ratelimit';
import type { CriticResponse, MastermindResponse, WorkhorseResponse } from '../../src/lib/schemas';

const FIXED_NOW = (): Date => new Date('2026-12-09T06:00:00.000Z');

const validInput: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  notes: 'Outdoor lawn',
  today: '2026-12-09',
};

async function invoke(
  handler: ApiHandler,
  method: 'GET' | 'POST',
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  let raw = '';
  const res: ApiResponse = {
    statusCode: 200,
    setHeader: () => undefined,
    end(chunk) {
      raw = chunk ?? '';
    },
  };
  await handler({ method, headers: {}, body }, res);
  return { status: res.statusCode, body: JSON.parse(raw) as unknown };
}

function fakeClient(generateJson: GeminiClient['generateJson']): GeminiClient {
  return {
    model: 'm',
    embedModel: 'e',
    generateJson,
    generateGroundedSearch: vi.fn(),
    embedTexts: vi.fn(),
  };
}

describe('lib/agent-utils', () => {
  it('clamps client today to ±1 day of server UTC date and keeps eventDate >= today', () => {
    const within = clampEventInputToday(validInput, FIXED_NOW());
    expect(within.today).toBe('2026-12-09');
    expect(within.eventDate).toBe('2027-02-22');

    const stale = clampEventInputToday(
      { ...validInput, today: '2026-11-01', eventDate: '2026-11-15' },
      FIXED_NOW(),
    );
    expect(stale.today).toBe('2026-12-08');
    expect(stale.eventDate).toBe('2026-12-08');

    const ahead = clampEventInputToday({ ...validInput, today: '2027-01-01' }, FIXED_NOW());
    expect(ahead.today).toBe('2026-12-10');
  });
});

describe('api/mastermind', () => {
  it('returns sanitised AI plan with task ids and serves repeats from cache', async () => {
    const gen = vi.fn().mockResolvedValue({
      summary: '<b>Wedding</b> plan for 150 guests.',
      tasks: [
        { workstream: 'schedule', title: 'Timeline', instructions: 'Build milestones.' },
        { workstream: 'budget', title: 'Budget', instructions: 'Split ₹6,00,000.' },
        { workstream: 'checklist', title: 'Checklist', instructions: 'List tasks.' },
      ],
    });
    const handler = createMastermindHandler({
      getClient: () => fakeClient(gen),
      cache: new TtlLruCache<MastermindResponse>(),
      rateLimiter: new SlidingWindowRateLimiter(),
      now: FIXED_NOW,
    });
    const res = await invoke(handler, 'POST', { input: validInput });
    expect(res.status).toBe(200);
    const body = res.body as MastermindResponse;
    expect(body.source).toBe('ai');
    expect(body.plan.summary).toBe('Wedding plan for 150 guests.');
    expect(body.plan.tasks.map((t) => t.id)).toEqual([
      'task-schedule',
      'task-budget',
      'task-checklist',
    ]);
    await invoke(handler, 'POST', { input: validInput });
    expect(gen).toHaveBeenCalledTimes(1);
  });

  it('falls back on no key, throw, and bad/sanitised-empty schema', async () => {
    const noKey = await invoke(
      createMastermindHandler({ getClient: () => null, now: FIXED_NOW }),
      'POST',
      { input: validInput },
    );
    expect((noKey.body as MastermindResponse).source).toBe('fallback');

    const boom = await invoke(
      createMastermindHandler({
        getClient: () => fakeClient(vi.fn().mockRejectedValue(new Error('network'))),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput },
    );
    expect((boom.body as MastermindResponse).source).toBe('fallback');

    const zodFail = await invoke(
      createMastermindHandler({
        getClient: () => fakeClient(vi.fn().mockRejectedValue(new ZodError([]))),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput },
    );
    expect((zodFail.body as MastermindResponse).source).toBe('fallback');

    const emptySummary = await invoke(
      createMastermindHandler({
        getClient: () =>
          fakeClient(
            vi.fn().mockResolvedValue({
              summary: '<i></i>',
              tasks: [
                { workstream: 'schedule', title: 'A', instructions: 'B' },
                { workstream: 'budget', title: 'A', instructions: 'B' },
                { workstream: 'checklist', title: 'A', instructions: 'B' },
              ],
            }),
          ),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput },
    );
    expect((emptySummary.body as MastermindResponse).source).toBe('fallback');

    const dupWorkstream = await invoke(
      createMastermindHandler({
        getClient: () =>
          fakeClient(
            vi.fn().mockResolvedValue({
              summary: 'Ok',
              tasks: [
                { workstream: 'schedule', title: 'A', instructions: 'B' },
                { workstream: 'schedule', title: 'A', instructions: 'B' },
                { workstream: 'checklist', title: 'A', instructions: 'B' },
              ],
            }),
          ),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput },
    );
    expect((dupWorkstream.body as MastermindResponse).source).toBe('fallback');
  });

  it('rejects bad body with 400, rejects GET with 405, and works with default deps', async () => {
    const handler = createMastermindHandler({ getClient: () => null, now: FIXED_NOW });
    expect((await invoke(handler, 'POST', { input: { bad: true } })).status).toBe(400);
    expect((await invoke(handler, 'GET')).status).toBe(405);

    const prev = process.env['GEMINI_API_KEY'];
    delete process.env['GEMINI_API_KEY'];
    const defRes = await invoke(createMastermindHandler(), 'POST', { input: validInput });
    expect(defRes.status).toBe(200);
    expect((defRes.body as MastermindResponse).source).toBe('fallback');
    if (prev !== undefined) process.env['GEMINI_API_KEY'] = prev;
  });
});

describe('api/workhorse', () => {
  const schedTask: MastermindTask = {
    id: 'task-schedule',
    workstream: 'schedule',
    title: 'Schedule',
    instructions: 'Plan dates.',
  };
  const budgetTask: MastermindTask = {
    id: 'task-budget',
    workstream: 'budget',
    title: 'Budget',
    instructions: 'Split budget.',
  };
  const checkTask: MastermindTask = {
    id: 'task-checklist',
    workstream: 'checklist',
    title: 'Checklist',
    instructions: 'List tasks.',
  };

  it('handles schedule, budget (with rounding), and checklist AI responses', async () => {
    const schedHandler = createWorkhorseHandler({
      getClient: () =>
        fakeClient(
          vi.fn().mockResolvedValue({
            items: [
              { date: '2027-01-10', title: '<b>Book venue</b>', phase: 'booking' },
              { date: '2027-01-12', title: '<i></i>', phase: 'booking' },
            ],
          }),
        ),
      cache: new TtlLruCache<WorkhorseResponse>(),
      rateLimiter: new SlidingWindowRateLimiter(),
      now: FIXED_NOW,
    });
    const schedRes = (
      await invoke(schedHandler, 'POST', { input: validInput, task: schedTask, feedback: [] })
    ).body as WorkhorseResponse;
    expect(schedRes.source).toBe('ai');
    expect(schedRes.artifact).toEqual({
      workstream: 'schedule',
      items: [{ id: 'sched-1', date: '2027-01-10', title: 'Book venue', phase: 'booking' }],
    });

    const budgetHandler = createWorkhorseHandler({
      getClient: () =>
        fakeClient(
          vi.fn().mockResolvedValue({
            lines: [
              { category: 'Venue', amount: 200000.6, note: '<b>Hall</b>' },
              { category: '<i></i>', amount: 1000, note: 'Ignored' },
            ],
          }),
        ),
      now: FIXED_NOW,
    });
    const budgetRes = (
      await invoke(budgetHandler, 'POST', { input: validInput, task: budgetTask, feedback: [] })
    ).body as WorkhorseResponse;
    expect(budgetRes.source).toBe('ai');
    expect(budgetRes.artifact).toEqual({
      workstream: 'budget',
      lines: [{ category: 'Venue', amount: 200_001, note: 'Hall' }],
    });

    const checkHandler = createWorkhorseHandler({
      getClient: () =>
        fakeClient(
          vi.fn().mockResolvedValue({
            items: [
              { text: 'Send invites', dueDate: '2027-01-15' },
              { text: '<b></b>', dueDate: '2027-01-20' },
            ],
          }),
        ),
      now: FIXED_NOW,
    });
    const checkRes = (
      await invoke(checkHandler, 'POST', { input: validInput, task: checkTask, feedback: [] })
    ).body as WorkhorseResponse;
    expect(checkRes.source).toBe('ai');
    expect(checkRes.artifact).toEqual({
      workstream: 'checklist',
      items: [{ id: 'check-1', text: 'Send invites', dueDate: '2027-01-15' }],
    });
  });

  it('falls back on no key, throw, and empty sanitised output; rejects 400 and 405', async () => {
    const noKey = await invoke(
      createWorkhorseHandler({ getClient: () => null, now: FIXED_NOW }),
      'POST',
      { input: validInput, task: budgetTask, feedback: [] },
    );
    expect((noKey.body as WorkhorseResponse).source).toBe('fallback');

    const thrown = await invoke(
      createWorkhorseHandler({
        getClient: () => fakeClient(vi.fn().mockRejectedValue(new Error('fail'))),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput, task: schedTask, feedback: [] },
    );
    expect((thrown.body as WorkhorseResponse).source).toBe('fallback');

    const emptySched = await invoke(
      createWorkhorseHandler({
        getClient: () =>
          fakeClient(
            vi.fn().mockResolvedValue({
              items: [{ date: '2027-01-10', title: '<b></b>', phase: 'booking' }],
            }),
          ),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput, task: schedTask, feedback: [] },
    );
    expect((emptySched.body as WorkhorseResponse).source).toBe('fallback');

    const emptyBudget = await invoke(
      createWorkhorseHandler({
        getClient: () =>
          fakeClient(
            vi.fn().mockResolvedValue({
              lines: [{ category: '<b></b>', amount: 1000, note: 'x' }],
            }),
          ),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput, task: budgetTask, feedback: [] },
    );
    expect((emptyBudget.body as WorkhorseResponse).source).toBe('fallback');

    const emptyCheck = await invoke(
      createWorkhorseHandler({
        getClient: () =>
          fakeClient(
            vi.fn().mockResolvedValue({
              items: [{ text: '<i></i>', dueDate: '2027-01-10' }],
            }),
          ),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput, task: checkTask, feedback: [] },
    );
    expect((emptyCheck.body as WorkhorseResponse).source).toBe('fallback');

    const handler = createWorkhorseHandler({ getClient: () => null, now: FIXED_NOW });
    expect((await invoke(handler, 'POST', { bad: 1 })).status).toBe(400);
    expect((await invoke(handler, 'GET')).status).toBe(405);

    const prev = process.env['GEMINI_API_KEY'];
    delete process.env['GEMINI_API_KEY'];
    const defRes = await invoke(createWorkhorseHandler(), 'POST', {
      input: validInput,
      task: checkTask,
      feedback: [],
    });
    expect((defRes.body as WorkhorseResponse).source).toBe('fallback');
    if (prev !== undefined) process.env['GEMINI_API_KEY'] = prev;
  });
});

describe('api/critic', () => {
  const artifact = {
    workstream: 'schedule' as const,
    items: [{ id: 'sched-1', date: '2027-01-10', title: 'Book hall', phase: 'booking' as const }],
  };

  it('maps at most one blocking issue to AI_BLOCKER error and others to AI_REVIEW warnings', async () => {
    const handler = createCriticHandler({
      getClient: () =>
        fakeClient(
          vi.fn().mockResolvedValue({
            issues: [
              { message: '<b>No rain backup</b> for outdoor lawn.', blocking: true },
              { message: 'Second blocker downgraded to warning.', blocking: true },
              { message: '<i></i>', blocking: false },
              { message: 'Advisory note.', blocking: false },
              { message: 'Extra fourth issue truncated.', blocking: false },
            ],
          }),
        ),
      cache: new TtlLruCache<CriticResponse>(),
      rateLimiter: new SlidingWindowRateLimiter(),
      now: FIXED_NOW,
    });
    const res = await invoke(handler, 'POST', { input: validInput, artifact });
    expect(res.status).toBe(200);
    expect(res.body as CriticResponse).toEqual({
      source: 'ai',
      issues: [
        {
          code: 'AI_BLOCKER',
          severity: 'error',
          message: 'No rain backup for outdoor lawn.',
          workstream: 'schedule',
        },
        {
          code: 'AI_REVIEW',
          severity: 'warning',
          message: 'Second blocker downgraded to warning.',
          workstream: 'schedule',
        },
        {
          code: 'AI_REVIEW',
          severity: 'warning',
          message: 'Advisory note.',
          workstream: 'schedule',
        },
      ],
    });
  });

  it('falls back to [] on no key, throw, and schema error; rejects 400 and 405', async () => {
    const noKey = await invoke(
      createCriticHandler({ getClient: () => null, now: FIXED_NOW }),
      'POST',
      { input: validInput, artifact },
    );
    expect(noKey.body as CriticResponse).toEqual({ source: 'fallback', issues: [] });

    const thrown = await invoke(
      createCriticHandler({
        getClient: () => fakeClient(vi.fn().mockRejectedValue(new ZodError([]))),
        now: FIXED_NOW,
      }),
      'POST',
      { input: validInput, artifact },
    );
    expect(thrown.body as CriticResponse).toEqual({ source: 'fallback', issues: [] });

    const handler = createCriticHandler({ getClient: () => null, now: FIXED_NOW });
    expect((await invoke(handler, 'POST', { input: validInput })).status).toBe(400);
    expect((await invoke(handler, 'GET')).status).toBe(405);

    const prev = process.env['GEMINI_API_KEY'];
    delete process.env['GEMINI_API_KEY'];
    const defRes = await invoke(createCriticHandler(), 'POST', { input: validInput, artifact });
    expect((defRes.body as CriticResponse).source).toBe('fallback');
    if (prev !== undefined) process.env['GEMINI_API_KEY'] = prev;
  });
});
