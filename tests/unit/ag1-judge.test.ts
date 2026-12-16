import { afterEach, describe, expect, it } from 'vitest';
import {
  classifyIssueOrigin,
  computeHealthScore,
  evaluatePlanHealth,
  KNOWN_CODE_RULE_CODES,
} from '../../src/core/ag1/health';
import type { FinalPlan } from '../../src/core/types';
import { setActivePlan } from '../../src/ui/ag1/plan-store';
import { buildJudgePanel } from '../../src/ui/ag1/tab-judge';
import { installFakeDom } from './ag1-dom-helper';

const PLAN_WITH_OBJECTIONS: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 600_000,
    guests: 150,
    today: '2026-12-16',
  },
  mastermind: { summary: 'Wedding plan', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-20', title: 'Book venue', phase: 'planning' },
    { id: 's2', date: '2027-01-05', title: 'Lock caterer', phase: 'booking' },
    { id: 's3', date: '2027-01-20', title: 'Send invites', phase: 'booking' },
    { id: 's4', date: '2027-02-05', title: 'Confirm decor', phase: 'booking' },
    { id: 's5', date: '2027-02-18', title: 'Final rehearsal', phase: 'final-week' },
    { id: 's6', date: '2027-02-22', title: 'Wedding day', phase: 'event-day' },
  ],
  budget: [
    { category: 'Venue', amount: 150_000, note: 'Hall' },
    { category: 'Catering', amount: 240_000, note: '150 guests' },
    { category: 'Decor', amount: 150_000, note: 'Stage' },
    { category: 'Contingency', amount: 60_000, note: '10% reserve' },
  ],
  checklist: Array.from({ length: 10 }, (_, i) => ({
    id: `c${String(i + 1)}`,
    text: `Checklist task ${String(i + 1)}`,
    dueDate: '2027-02-01',
  })),
  rounds: { schedule: 0, budget: 1, checklist: 0 },
  repaired: ['budget'],
  events: [
    {
      agent: 'workhorse',
      kind: 'draft',
      workstream: 'budget',
      round: 1,
      message: 'Drafted 4 lines',
    },
    {
      agent: 'devils-advocate',
      kind: 'reject',
      workstream: 'budget',
      round: 1,
      message: 'Budget sum off',
      issues: [
        {
          code: 'BUDGET_SUM_MISMATCH',
          severity: 'error',
          message: 'Off by ₹42,000',
          workstream: 'budget',
        },
        {
          code: 'AI_BLOCKER',
          severity: 'error',
          message: 'Missing rain canopy',
          workstream: 'budget',
        },
      ],
    },
    {
      agent: 'workhorse',
      kind: 'revise',
      workstream: 'budget',
      round: 2,
      message: 'Balanced budget',
    },
    {
      agent: 'devils-advocate',
      kind: 'repair',
      workstream: 'budget',
      round: 2,
      message: 'Rules verified',
    },
  ],
  source: 'mixed',
};

describe('core/ag1/health', () => {
  it('derives known rule codes from core modules and classifies CODE vs AI', () => {
    expect(KNOWN_CODE_RULE_CODES.has('BUDGET_SUM_MISMATCH')).toBe(true);
    expect(KNOWN_CODE_RULE_CODES.has('SCHEDULE_NO_EVENT_DAY')).toBe(true);
    expect(classifyIssueOrigin('BUDGET_SUM_MISMATCH')).toBe('CODE');
    expect(classifyIssueOrigin('AI_BLOCKER')).toBe('AI');
    expect(classifyIssueOrigin('AI_REVIEW')).toBe('AI');
  });

  it('computes health score with exact formula and floor at 0', () => {
    expect(computeHealthScore(0, 0, 0)).toBe(100);
    expect(computeHealthScore(1, 2, 1)).toBe(73);
    expect(computeHealthScore(10, 0, 0)).toBe(0);
  });

  it('builds objection ledger and workstream audits from plan events', () => {
    const report = evaluatePlanHealth(PLAN_WITH_OBJECTIONS);
    expect(report.finalScore).toBe(98);
    expect(report.firstDraftScore).toBeLessThan(report.finalScore);
    expect(report.objections).toHaveLength(2);
    expect(report.objections[0]?.origin).toBe('CODE');
    expect(report.objections[1]?.origin).toBe('AI');
    expect(report.objections[0]?.resolution).toContain('Fixed by Workhorse after round 1');
    expect(report.workstreams).toHaveLength(3);
    expect(report.workstreams[1]?.draftRecorded).toBe(true);
    expect(report.workstreams[0]?.draftRecorded).toBe(false);
  });

  it('handles repair-only, open-warning, and zero-objection plans', () => {
    const clean = evaluatePlanHealth({
      ...PLAN_WITH_OBJECTIONS,
      repaired: [],
      events: [
        {
          agent: 'devils-advocate',
          kind: 'reject',
          workstream: 'checklist',
          round: 1,
          message: 'Minor warning',
          issues: [
            {
              code: 'AI_REVIEW',
              severity: 'warning',
              message: 'Add backup',
              workstream: 'checklist',
            },
          ],
        },
        {
          agent: 'devils-advocate',
          kind: 'reject',
          workstream: 'schedule',
          round: 1,
          message: 'Repaired directly',
        },
        {
          agent: 'devils-advocate',
          kind: 'repair',
          workstream: 'schedule',
          round: 1,
          message: 'Fixed',
        },
        {
          agent: 'devils-advocate',
          kind: 'reject',
          workstream: 'budget',
          message: 'Unrepaired error',
          issues: [
            { code: 'BUDGET_EMPTY', severity: 'error', message: 'Empty', workstream: 'budget' },
          ],
        },
        {
          agent: 'workhorse',
          kind: 'draft',
          workstream: 'schedule',
          round: 1,
          message: 'Drafted 6',
        },
      ],
    });
    expect(clean.objections[0]?.resolution).toBe('Open warning');
    expect(clean.objections[1]?.resolution).toBe('Repaired by rules');
    expect(clean.objections[2]?.resolution).toBe('Resolved in final pass');
    expect(clean.workstreams[0]?.draftRecorded).toBe(true);
  });
});

describe('ui/ag1/tab-judge', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    setActivePlan(null);
    restoreDom?.();
    restoreDom = null;
  });

  it('renders health stamp, objection ledger badges, and workstream audit cards', () => {
    restoreDom = installFakeDom();
    const panel = buildJudgePanel(PLAN_WITH_OBJECTIONS);
    expect(panel.textContent).toContain('Plan Audit & Trust Ledger');
    expect(panel.textContent).toContain('First draft');
    expect(panel.textContent).toContain('caught by code');
    expect(panel.textContent).toContain('caught by AI');
    expect(panel.textContent).toContain('98');
    expect(panel.textContent).toContain('CODE · BUDGET_SUM_MISMATCH');
    expect(panel.textContent).toContain('AI · AI_BLOCKER');
    expect(panel.textContent).toContain('first draft not recorded');
    expect(panel.querySelectorAll('.ag1-fix-link')).toHaveLength(2);
  });

  it('shows Approved first time when there are no rejections', () => {
    restoreDom = installFakeDom();
    const panel = buildJudgePanel({
      ...PLAN_WITH_OBJECTIONS,
      rounds: { schedule: 0, budget: 0, checklist: 0 },
      repaired: [],
      events: [],
    });
    expect(panel.textContent).toContain('Approved first time');
  });
});
